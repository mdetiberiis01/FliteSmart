'use client';

import { PlaceField, PlaceOption } from './PlaceField';

const SUGGESTIONS: PlaceOption[] = [
  ['anywhere', 'Anywhere', 'Best fares around the world'],
  ['Europe', 'Europe'],
  ['Caribbean', 'Caribbean'],
  ['Southeast Asia', 'Southeast Asia'],
  ['East Asia', 'East Asia'],
  ['South America', 'South America'],
].map(([value, label, detail]) => ({ value, label, title: label, detail, kind: 'region' }));

interface Props {
  value: string;
  displayName?: string;
  onChange: (value: string, label: string) => void;
  invalid?: boolean;
}

export function DestinationInput({ displayName, value, ...props }: Props) {
  const known = SUGGESTIONS.find((s) => s.value === value)?.label;
  return (
    <PlaceField
      type="destination"
      label="To"
      placeholder="City, region or Anywhere"
      suggestions={SUGGESTIONS}
      value={value}
      displayName={displayName || known}
      {...props}
    />
  );
}
