import { bytesToBase64Url, message, number, text } from '../booking/protobuf';

/**
 * Opens one hotel on Google Hotels, on its prices, with the dates and guests filled in. Like
 * Google Flights links, these carry protocol buffers that Google doesn't document: `qs` names the
 * hotel and `ts` holds the stay. Field numbers come from links its own site makes, checked in a
 * browser on 2027-01-01. If Google changes them, the link still searches for the hotel by name.
 */
export function googleHotelUrl(
  hotel: { token: string; name: string; city: string },
  stay: { checkIn: string; checkOut: string; nights: number; adults: number }
): string {
  const day = (field: number, date: string) => {
    const [year, month, dayOfMonth] = date.split('-').map(Number);
    return message(field, [...number(1, year), ...number(2, month), ...number(3, dayOfMonth)]);
  };
  const guests = Array.from({ length: stay.adults }, () => message(1, number(1, 3))).flat(); // 3 = adult
  const ts = [
    ...number(1, 1),
    ...message(2, [...guests, ...number(2, 0)]),
    ...message(3, message(2, message(2, [...day(1, stay.checkIn), ...day(2, stay.checkOut), ...number(3, stay.nights)]))),
    ...message(5, message(1, text(7, 'USD'))),
  ];
  const query = new URLSearchParams({
    q: `${hotel.name} ${hotel.city}`,
    qs: bytesToBase64Url([...text(6, hotel.token), ...number(7, 13)]),
    ts: bytesToBase64Url(ts),
    ap: 'ugEGcHJpY2Vz', // the Prices tab
    // Same language, country and currency as our own lookups, so the prices match.
    hl: 'en',
    gl: 'us',
    curr: 'USD',
  });
  return `https://www.google.com/travel/search?${query}`;
}
