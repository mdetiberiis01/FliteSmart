import { vi } from 'vitest';

// Outside a real request, `after` throws.
vi.mock('next/server', async (original) => ({ ...await original<typeof import('next/server')>(), after: vi.fn() }));
