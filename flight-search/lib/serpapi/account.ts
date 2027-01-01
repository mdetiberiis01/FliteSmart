const REUSE_MS = 60_000;
const TIMEOUT_MS = 3_000;

export interface SerpApiPlan {
  searchesLeft: number;
  /** The day the plan renews, YYYY-MM-DD. Missing when there is no monthly plan. */
  renewsOn?: string;
}

let known: { at: number; plan: Promise<SerpApiPlan | null> } | undefined;

/** What is left of our SerpApi plan. Free to ask. Null if SerpApi doesn't say. */
export function getSerpApiPlan(): Promise<SerpApiPlan | null> {
  if (!known || Date.now() - known.at > REUSE_MS) known = { at: Date.now(), plan: loadPlan() };
  return known.plan;
}

async function loadPlan(): Promise<SerpApiPlan | null> {
  try {
    const url = `https://serpapi.com/account.json?${new URLSearchParams({ api_key: process.env.SERPAPI_KEY ?? '' })}`;
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const { total_searches_left: searchesLeft, plan_renewal_date: renewsOn } = await response.json();
    if (typeof searchesLeft !== 'number') throw new Error('did not say how many searches are left');
    return { searchesLeft, renewsOn: /^\d{4}-\d{2}-\d{2}$/.test(renewsOn) ? renewsOn : undefined };
  } catch (err) {
    console.error('[serpapi] account:', (err as Error).message);
    return null;
  }
}
