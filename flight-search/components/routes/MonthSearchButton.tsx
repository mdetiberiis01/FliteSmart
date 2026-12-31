'use client';

import { useRouter } from 'next/navigation';

interface Props {
  origin: string;
  originName: string;
  destination: string;
  destinationLabel: string;
  departureDate: string;
  tripDays: number;
  label: string;
}

/** A button rather than a link, so that a crawler following links never starts a paid search. */
export function MonthSearchButton({ origin, originName, destination, destinationLabel, departureDate, tripDays, label }: Props) {
  const router = useRouter();

  function search() {
    const [year, month] = departureDate.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const params = new URLSearchParams({
      origin,
      originName,
      destination,
      destinationLabel,
      flexibility: 'custom',
      customDateStart: `${departureDate.slice(0, 7)}-01`,
      customDateEnd: lastDay,
      tripType: 'roundtrip',
      tripDays: String(tripDays),
      cabinClass: 'economy',
      travelers: '1',
    });
    router.push(`/results?${params}`);
  }

  return (
    <button type="button" onClick={search} className="btn btn-secondary btn-sm sm:w-40">
      {label}
    </button>
  );
}
