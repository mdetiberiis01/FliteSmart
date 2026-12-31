'use client';

import { PlaceField } from './PlaceField';

interface Props {
  value: string;
  displayName: string;
  onChange: (code: string, name: string) => void;
  invalid?: boolean;
}

export function OriginInput(props: Props) {
  return <PlaceField type="origin" label="From" placeholder="City or airport" allowLocate {...props} />;
}
