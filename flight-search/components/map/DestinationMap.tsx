'use client';

import dynamic from 'next/dynamic';
import { SearchResult } from '@/types/search';

// Lazy load the actual map to avoid SSR issues
const MapInner = dynamic(() => import('./MapInner'), {
  ssr: false,
  loading: () => (
    <div className="h-64 panel flex items-center justify-center text-sm text-slate-600">
      Loading map…
    </div>
  ),
});

interface Props {
  results: SearchResult[];
  origin: string;
  cabinClass: string;
  travelers: number;
}

export function DestinationMap(props: Props) {
  return <MapInner {...props} />;
}
