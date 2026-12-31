'use client';

import { useRouter } from 'next/navigation';

interface Props {
  origin: string;
  originName: string;
  destination: string;
  departureDate: string;
  tripDays: number;
  label: string;
}

/** A button rather than a link, so that a crawler following links never starts a paid search. */
export function MonthSearchButton({ origin, originName, destination, departureDate, tripDays, label }: Props) {
  const router = useRouter();

  function search() {
    const params = new URLSearchParams({
      origin,
      originName,
      destination,
      flexibility: 'custom',
      customDateStart: departureDate,
      customDateEnd: departureDate,
      tripType: 'roundtrip',
      tripDays: String(tripDays),
      cabinClass: 'economy',
      travelers: '1',
    });
    router.push(`/results?${params}`);
  }

  return (
    <button type="button" onClick={search} className="btn btn-secondary btn-sm whitespace-nowrap">
      {label}
    </button>
  );
}
