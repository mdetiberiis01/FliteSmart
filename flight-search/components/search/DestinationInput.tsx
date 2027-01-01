'use client';

import { PlaceField, PlaceOption } from './PlaceField';

const SUGGESTIONS: PlaceOption[] = [
  ['anywhere', 'Anywhere', 'Best prices around the world'],
  ['Europe', 'Europe'],
  ['Caribbean', 'Caribbean'],
  ['Southeast Asia', 'Southeast Asia'],
  ['East Asia', 'East Asia'],
  ['South America', 'South America'],
].map(([value, label, detail]) => ({ value, label, title: label, detail, kind: 'region' }));

/** A place picked as an airport still names its city: "London (LHR)". */
const withoutCode = (label?: string) => label?.replace(/ \([A-Z]{3}\)$/, '');

interface Props {
  value: string;
  displayName?: string;
  onChange: (value: string, label: string) => void;
  invalid?: boolean;
  /** Hotel searches look for cities and towns instead of airports. */
  forHotels?: boolean;
}

export function DestinationInput({ displayName, value, forHotels, ...props }: Props) {
  const known = SUGGESTIONS.find((s) => s.value === value)?.label;
  return (
    <PlaceField
      type={forHotels ? 'stay' : 'destination'}
      label={forHotels ? 'Where' : 'To'}
      placeholder={forHotels ? 'City, town or Anywhere' : 'City, region or Anywhere'}
      suggestions={SUGGESTIONS}
      value={value}
      displayName={known || (forHotels ? withoutCode(displayName) : displayName)}
      {...props}
    />
  );
}
