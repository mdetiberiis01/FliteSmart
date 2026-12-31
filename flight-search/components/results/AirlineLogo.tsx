'use client';

import { useState } from 'react';

export function AirlineLogo({ code, name, size = 32 }: { code: string; name?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!code || failed) {
    return (
      <span
        className="grid place-items-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600 shrink-0"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {code || '–'}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://www.gstatic.com/flights/airline_logos/70px/${code}.png`}
      alt={name || code}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="object-contain shrink-0"
    />
  );
}
