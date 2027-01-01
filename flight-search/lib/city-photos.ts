export interface CityPhoto {
  /** The attraction in the picture, shown as the caption. */
  name: string;
  /** Unsplash photo id. All are free for commercial use under the Unsplash License. */
  id: string;
}

// Look at a photo before adding it, cropped to 3:2, and check the place on its Unsplash page:
// their search results mix in other cities. In names, letters beyond Western European ones
// (such as ō) make the homepage download a second font file.
export const CITY_PHOTOS = {
  Tokyo: [
    { name: 'Senso-ji Temple', id: '1580167227251-be70f01b0c51' },
    { name: 'Shibuya Crossing', id: '1532236204992-f5e85c024202' },
    { name: 'Tokyo Tower', id: '1536098561742-ca998e48cbcc' },
  ],
  Bali: [
    { name: 'Ulun Danu Beratan Temple', id: '1537996194471-e657df975ab4' },
    { name: 'Tegallalang rice terraces', id: '1715755455989-76413081ad10' },
    { name: 'Tanah Lot', id: '1553902000-e036b7d05af5' },
  ],
  Paris: [
    { name: 'Eiffel Tower', id: '1502602898657-3e91760cbb34' },
    { name: 'The Louvre', id: '1567942585146-33d62b775db0' },
    { name: 'Arc de Triomphe', id: '1595540089942-545def48cf3e' },
  ],
  Barcelona: [
    { name: 'Sagrada Família', id: '1568797473991-0e59d131ec5b' },
    { name: 'Park Güell', id: '1630219694734-fe47ab76b15e' },
    { name: 'Casa Batlló', id: '1579282240050-352db0a14c21' },
  ],
  London: [
    { name: 'Tower Bridge', id: '1599676603816-0f92b2d713d2' },
    { name: 'Big Ben', id: '1486299267070-83823f5448dd' },
    { name: 'St Paul’s Cathedral', id: '1571528442959-50947a160c08' },
  ],
  Dubai: [
    { name: 'Burj Khalifa', id: '1512453979798-5ea266f8880c' },
    { name: 'Burj Al Arab', id: '1518684079-3c830dcef090' },
    { name: 'Palm Jumeirah', id: '1786991810391-e28ee367c3aa' },
  ],
  Seoul: [
    { name: 'Gyeongbokgung Palace', id: '1638964663550-e2123ac8900b' },
    { name: 'N Seoul Tower', id: '1541694764078-df09dec4f9c8' },
    { name: 'Bukchon Hanok Village', id: '1535189043414-47a3c49a0bed' },
  ],
  Singapore: [
    { name: 'Marina Bay Sands', id: '1525625293386-3f8f99389edd' },
    { name: 'Gardens by the Bay', id: '1552415274-73ad7198cb93' },
    { name: 'Merlion Park', id: '1552790920-0ba96dc99d01' },
  ],
  Phuket: [
    { name: 'Big Buddha', id: '1707789189391-9fe2e754bb8b' },
    { name: 'Phuket Old Town', id: '1687842542880-0f42a42f89a9' },
    { name: 'Maya Bay, Phi Phi Islands', id: '1534008897995-27a23e859048' },
  ],
  Sydney: [
    { name: 'Sydney Opera House', id: '1523428096881-5bd79d043006' },
    { name: 'Bondi Beach', id: '1582076197950-7a1dcdd1e07f' },
    { name: 'Sydney Harbour Bridge', id: '1759791469476-603f332c3d00' },
  ],
} satisfies Record<string, CityPhoto[]>;

/** A city that has photos. Homepage destinations use this type, so none can be added without them. */
export type PhotoCity = keyof typeof CITY_PHOTOS;

export function cityPhotos(city: string): CityPhoto[] {
  return CITY_PHOTOS[city as PhotoCity] ?? [];
}

export function photoUrl(id: string, width: number, height = Math.round((width * 2) / 3)): string {
  return `https://images.unsplash.com/photo-${id}?w=${width}&h=${height}&fit=crop&auto=format&q=75`;
}

/**
 * Which photos to load and which to show after `step` changes. Photos load one step ahead,
 * a photo that failed is skipped, and until one has loaded the photo before it stays up.
 */
export function pickSlides(
  photos: CityPhoto[],
  { step, playing, loaded, failed }: { step: number; playing: boolean; loaded: string[]; failed: string[] }
): { load: CityPhoto[]; shown?: CityPhoto } {
  const usable = photos.filter((p) => !failed.includes(p.id));
  const load = usable.slice(0, step + (playing ? 2 : 1));
  const upToNow = usable.slice(0, (step % usable.length) + 1);
  return { load, shown: upToNow.findLast((p) => loaded.includes(p.id)) ?? usable[0] };
}
