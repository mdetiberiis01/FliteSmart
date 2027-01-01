import { AsyncLocalStorage } from 'node:async_hooks';
import { createHmac, randomUUID } from 'node:crypto';
import type { NextRequest } from 'next/server';
import type { LimitReached } from '@/types/limits';
import { getSerpApiPlan } from '../serpapi/account';
import { within } from '../utils/within';
import { getSupabaseAdmin } from '../supabase/client';
import { getRequestUser } from '../supabase/request-auth';
import {
  HOMEPAGE_LOOKUPS_PER_DAY, LOOKUPS_KEPT_FOR_ALERTS, NETWORK_MULTIPLE,
  SIGNED_IN_LOOKUPS_PER_DAY, SITE_LOOKUPS_PER_MONTH, VISITOR_LOOKUPS_PER_DAY,
} from './search-budget';

/**
 * Limits the paid lookups that visitors' searches make. Counts are kept in the paid_lookups table.
 * If the database can't be reached, searches carry on without limits: the SerpApi plan has its own
 * hard stop, so this can't run up a bill.
 */

type Kind = 'search' | 'homepage';

interface Visit {
  kind: Kind;
  person: string;
  network: string;
  signedIn: boolean;
  siteSince: string;
  siteLimit: number;
  siteResetsAt?: string;
  reached?: LimitReached;
}

const COOKIE = 'fs_visitor';
const COOKIE_DAYS = 180;
const DB_TIMEOUT_MS = 3_000;
const DAY_MS = 86_400_000;
/** SerpApi stamps a reply when its search starts. One stamped before we asked was already paid for. */
const CLOCK_SLACK_MS = 2_000;

const visits = new AsyncLocalStorage<Visit>();

export class LookupLimitError extends Error {
  constructor(scope: LimitReached['scope']) {
    super(`lookup limit reached: ${scope}`);
  }
}

/** Addresses, visitor ids and account ids are only ever stored as keyed hashes. */
function hash(value: string): string {
  return createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').update(value).digest('base64url').slice(0, 24);
}

/** One home or office. An IPv6 connection hands out many addresses that share their first four groups. */
export function networkOf(address: string): string {
  if (!address.includes(':') || address.includes('.')) return address.split(':').pop()!;
  const [start, end] = address.toLowerCase().split('::');
  const head = start ? start.split(':') : [];
  const tail = end ? end.split(':') : [];
  const gap = end === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  const groups = [...head, ...Array<string>(gap).fill('0'), ...tail];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

/** The day one month before a renewal date, which is when the current billing month began. */
export function billingMonthStart(renewsOn: string): string {
  const [year, month, day] = renewsOn.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 2, Math.min(day, lastDay))).toISOString();
}

export interface Limits {
  /** Counts every paid lookup that `work` makes, and stops them at the limit. */
  run<T>(work: () => Promise<T>): Promise<T>;
  /** Set once a lookup has been refused. */
  reached(): LimitReached | undefined;
  /** Send these with the response, so the same visitor is recognized next time. */
  headers: Record<string, string>;
}

/** Works out who is searching. People who are signed in get more lookups. */
export async function limitsFor(req: NextRequest, kind: Kind): Promise<Limits> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { run: (work) => work(), reached: () => undefined, headers: {} };
  }

  const known = req.cookies.get(COOKIE)?.value;
  const visitor = known && /^[0-9a-f-]{36}$/.test(known) ? known : randomUUID();
  const [account, plan] = await Promise.all([within(DB_TIMEOUT_MS, getRequestUser(req)), getSerpApiPlan()]);
  // Vercel sets this header itself, so a visitor can't choose what it says.
  const address = req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';

  const visit: Visit = {
    kind,
    person: hash(account ? `user:${account.user.id}` : `visitor:${visitor}`),
    network: hash(`network:${networkOf(address)}`),
    signedIn: Boolean(account),
    siteSince: plan?.renewsOn ? billingMonthStart(plan.renewsOn) : new Date(Date.now() - 31 * DAY_MS).toISOString(),
    siteLimit: plan && plan.searchesLeft <= LOOKUPS_KEPT_FOR_ALERTS ? 0 : SITE_LOOKUPS_PER_MONTH,
    siteResetsAt: plan?.renewsOn && `${plan.renewsOn}T00:00:00.000Z`,
  };
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return {
    run: (work) => visits.run(visit, work),
    reached: () => visit.reached,
    headers: known === visitor ? {} : {
      'Set-Cookie': `${COOKIE}=${visitor}; Path=/; Max-Age=${COOKIE_DAYS * 86_400}; HttpOnly; SameSite=Lax${secure}`,
    },
  };
}

interface CountedLookup {
  /** The provider replied. `createdAt` tells a new search from a saved reply, which was free. */
  answered(createdAt?: string): Promise<void>;
  failed(maybeCharged: boolean): Promise<void>;
}

/**
 * Counts one lookup for the visitor who is searching. Throws LookupLimitError when a limit is
 * reached and no saved reply exists. Returns null outside `limitsFor(...).run`, such as for price
 * alerts, and when the database can't say.
 */
export async function countLookup(lookup: unknown): Promise<CountedLookup | null> {
  const visit = visits.getStore();
  if (!visit) return null;

  // Each deployment environment saves its own replies.
  const key = hash(JSON.stringify([lookup, process.env.VERCEL_PROJECT_ID, process.env.VERCEL_ENV]));
  const startedAt = Date.now();
  const claim = await claimLookup(visit, key);
  if (!claim) return null;

  if (claim.outcome === 'person' || claim.outcome === 'network' || claim.outcome === 'site') {
    visit.reached ??= {
      scope: claim.outcome,
      signedIn: visit.signedIn,
      resetsAt: claim.outcome === 'site' ? visit.siteResetsAt : new Date((Math.floor(Date.now() / DAY_MS) + 1) * DAY_MS).toISOString(),
    };
    throw new LookupLimitError(claim.outcome);
  }

  const { id } = claim;
  return {
    async answered(createdAt) {
      const created = Date.parse(createdAt ?? '');
      const wasSaved = !Number.isNaN(created) && created < startedAt - CLOCK_SLACK_MS;
      // Only now can others reuse it: until a reply is saved, the same search made again costs again.
      if (id !== null) await settleLookup(id, !wasSaved, true);
      // We expected a saved reply, but it had been cleared and was paid for again.
      if (id === null && !Number.isNaN(created) && !wasSaved) await claimLookup(visit, key, true);
    },
    async failed(maybeCharged) {
      if (id !== null) await settleLookup(id, maybeCharged, false);
    },
  };
}

interface Claim {
  outcome: 'saved' | 'counted' | LimitReached['scope'];
  id: number | null;
}

async function claimLookup(visit: Visit, key: string, force = false): Promise<Claim | null> {
  const perDay = visit.kind === 'homepage' ? HOMEPAGE_LOOKUPS_PER_DAY
    : visit.signedIn ? SIGNED_IN_LOOKUPS_PER_DAY : VISITOR_LOOKUPS_PER_DAY;
  const rows = await callDatabase<Claim[]>('claim_paid_lookup', {
    p_key: key,
    p_kind: visit.kind,
    p_person: visit.person,
    p_network: visit.network,
    p_person_limit: perDay,
    p_network_limit: perDay * NETWORK_MULTIPLE,
    p_site_limit: visit.siteLimit,
    p_site_since: visit.siteSince,
    p_force: force,
  });
  return rows?.[0] ?? null;
}

async function settleLookup(id: number, charged: boolean, reusable: boolean): Promise<void> {
  await callDatabase('settle_paid_lookup', { p_id: id, p_charged: charged, p_reusable: reusable });
}

/** Null if the database fails, or if migration 0004_paid_lookups.sql hasn't been run. */
async function callDatabase<T>(name: string, args: Record<string, unknown>): Promise<T | null> {
  try {
    const { data, error } = await getSupabaseAdmin().rpc(name, args).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw new Error(error.message);
    return data as T;
  } catch (err) {
    console.error(`[limits] ${name} failed, so this lookup is not limited:`, (err as Error).message);
    return null;
  }
}
