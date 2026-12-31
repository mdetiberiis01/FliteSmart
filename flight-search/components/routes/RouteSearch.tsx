'use client';

import { SearchForm } from '@/components/search/SearchForm';
import { useSearchForm } from '@/hooks/useSearchForm';

interface Props {
  origin: string;
  originName: string;
  destination: string;
  destinationLabel: string;
}

export function RouteSearch(route: Props) {
  const hook = useSearchForm(route);
  return <SearchForm hook={hook} />;
}
