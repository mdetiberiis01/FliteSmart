import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { blockInProduction } from '@/lib/dev-only';
import { isMockMode } from '@/lib/search/orchestrator';

const MOCK_FLAG = path.join(process.cwd(), '.mock-mode');

export async function GET() {
  const blocked = blockInProduction();
  if (blocked) return blocked;
  return NextResponse.json({ mockMode: isMockMode() });
}

export async function POST(req: Request) {
  const blocked = blockInProduction();
  if (blocked) return blocked;
  const { enabled } = await req.json();
  if (enabled) {
    fs.writeFileSync(MOCK_FLAG, '');
  } else {
    if (fs.existsSync(MOCK_FLAG)) fs.unlinkSync(MOCK_FLAG);
  }
  return NextResponse.json({ mockMode: isMockMode() });
}
