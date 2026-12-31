/** Aviasales sends only airline codes. Airlines missing here are shown by their code. */
const AIRLINES: Record<string, string> = {
  '4Y': 'Discover Airlines', '5J': 'Cebu Pacific', '6E': 'IndiGo', '7C': 'Jeju Air', A3: 'Aegean', AA: 'American',
  AC: 'Air Canada', AD: 'Azul', AF: 'Air France', AI: 'Air India', AK: 'AirAsia', AM: 'Aeromexico', AR: 'Aerolineas Argentinas',
  AS: 'Alaska', AT: 'Royal Air Maroc', AV: 'Avianca', AY: 'Finnair', AZ: 'ITA Airways', B6: 'JetBlue', BA: 'British Airways',
  BF: 'French bee', BR: 'EVA Air', BT: 'airBaltic', BW: 'Caribbean Airlines', CA: 'Air China', CI: 'China Airlines',
  CM: 'Copa', CX: 'Cathay Pacific', CZ: 'China Southern', DE: 'Condor', DL: 'Delta', DY: 'Norwegian', EI: 'Aer Lingus',
  EK: 'Emirates', ET: 'Ethiopian', EW: 'Eurowings', EY: 'Etihad', F9: 'Frontier', FI: 'Icelandair', FJ: 'Fiji Airways',
  FR: 'Ryanair', FZ: 'flydubai', G3: 'GOL', G4: 'Allegiant', GA: 'Garuda Indonesia', GF: 'Gulf Air', HA: 'Hawaiian',
  HU: 'Hainan', HX: 'Hong Kong Airlines', IB: 'Iberia', JL: 'Japan Airlines', JQ: 'Jetstar', KE: 'Korean Air', KL: 'KLM',
  KQ: 'Kenya Airways', KU: 'Kuwait Airways', LA: 'LATAM', LH: 'Lufthansa', LO: 'LOT', LX: 'SWISS', LY: 'El Al',
  MF: 'Xiamen Airlines', MH: 'Malaysia Airlines', MS: 'Egyptair', MU: 'China Eastern', N0: 'Norse Atlantic', NH: 'ANA',
  NK: 'Spirit', NZ: 'Air New Zealand', OS: 'Austrian', OZ: 'Asiana', PC: 'Pegasus', PR: 'Philippine Airlines',
  QF: 'Qantas', QR: 'Qatar Airways', RJ: 'Royal Jordanian', S4: 'Azores Airlines', SK: 'SAS', SN: 'Brussels Airlines',
  SQ: 'Singapore Airlines', SV: 'Saudia', SY: 'Sun Country', TG: 'Thai Airways', TK: 'Turkish Airlines', TP: 'TAP Air Portugal',
  TR: 'Scoot', TS: 'Air Transat', TW: "T'way Air", TX: 'Air Caraibes', U2: 'easyJet', UA: 'United', UL: 'SriLankan',
  UX: 'Air Europa', VB: 'Viva', VJ: 'VietJet', VN: 'Vietnam Airlines', VS: 'Virgin Atlantic', VY: 'Vueling',
  W6: 'Wizz Air', WN: 'Southwest', WS: 'WestJet', XQ: 'SunExpress', Y4: 'Volaris', YP: 'Air Premia', ZG: 'ZIPAIR',
};

export function airlineName(code: string): string {
  return AIRLINES[code] ?? code;
}
