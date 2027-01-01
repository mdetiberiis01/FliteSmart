'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { SearchResult } from '@/types/search';
import { getBookingLinks } from '@/lib/booking/booking-link';
import { formatPrice } from '@/lib/utils/format-price';
import { RATINGS } from '@/components/results/DealBadge';
import { getAirportCoords } from '@/lib/geo/airport-lookup';

interface Props {
  results: SearchResult[];
  origin: string;
  cabinClass: string;
  travelers: number;
}

type Rating = SearchResult['dealRating'];

const PINS: { rating: Rating; color: string; legend: string }[] = [
  { rating: 'great', color: '#34d399', legend: 'Great deal' },
  { rating: 'good', color: '#a7e3c5', legend: 'Good deal' },
  { rating: 'fair', color: '#f5b041', legend: 'Fair price' },
  { rating: 'above-average', color: '#f87171', legend: 'Higher than usual' },
  { rating: 'unknown', color: '#cbd5e1', legend: 'Not rated' },
];

function pinColor(rating: Rating): string {
  return (PINS.find((pin) => pin.rating === rating) ?? PINS[PINS.length - 1]).color;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

// CARTO basemaps require an API key (free tier) — see carto.com/basemaps/apikey
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_KEY || '';
const TILE_LIGHT = `https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`;

function markerDimensions(zoom: number): { size: number; fontSize: number; showPrice: boolean } {
  const rawSize = Math.round(Math.max(16, Math.min(68, zoom * 5.5 - 4)));
  const showPrice = rawSize >= 17;
  const fontSize = Math.round(Math.max(11, Math.min(16, zoom * 1.6 - 2)));
  const size = showPrice ? Math.max(rawSize, Math.round(fontSize * 3)) : rawSize;
  return { size, fontSize, showPrice };
}

type LeafletType = typeof import('leaflet');
type LeafletMap = ReturnType<LeafletType['map']>;
type LeafletMarker = ReturnType<LeafletType['marker']>;
type MarkerEntry = { marker: LeafletMarker; color: string; priceLabel: string };

function makeIcon(L: LeafletType, color: string, priceLabel: string, zoom: number) {
  const { size, fontSize, showPrice } = markerDimensions(zoom);
  return L.divIcon({
    className: '',
    html: `<div style="
      width:${size}px;height:${size}px;border-radius:50%;
      background:${color};
      border:2px solid rgba(255,255,255,0.9);
      display:flex;align-items:center;justify-content:center;
      font-size:${fontSize}px;font-weight:800;color:#000;
      box-shadow:0 2px 8px rgba(0,0,0,0.45);
      cursor:pointer;text-align:center;line-height:1;
    ">${showPrice ? priceLabel : ''}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function renderMarkers(
  L: LeafletType,
  map: LeafletMap,
  { results, cabinClass, travelers }: Props,
  markersRef: React.MutableRefObject<MarkerEntry[]>
) {
  // Clear existing destination markers
  for (const { marker } of markersRef.current) marker.remove();
  markersRef.current = [];

  // Cheapest price per city
  const cheapestByCity = new Map<string, SearchResult>();
  for (const result of results) {
    const cityKey = (result.destinationCity || result.destination).toLowerCase();
    const existing = cheapestByCity.get(cityKey);
    if (!existing || result.price < existing.price) cheapestByCity.set(cityKey, result);
  }

  const destPoints: [number, number][] = [];
  const zoom = map.getZoom();

  for (const result of cheapestByCity.values()) {
    const destCoords = getAirportCoords(result.destination);
    if (!destCoords) continue;

    destPoints.push(destCoords);

    const color = pinColor(result.dealRating);
    const priceLabel = result.price >= 1000
      ? '$' + (result.price / 1000).toFixed(result.price % 1000 === 0 ? 0 : 1) + 'k'
      : '$' + result.price;

    const depDate = result.departureDate
      ? new Date(result.departureDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : '';
    const retDate = result.returnDate
      ? new Date(result.returnDate + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : '';
    const rating = RATINGS[result.dealRating]?.label;
    const { main } = getBookingLinks(result, cabinClass, travelers);
    const city = escapeHtml(result.destinationCity || result.destination);
    const price = formatPrice(result.price, result.currency);

    const marker = L.marker(destCoords, { icon: makeIcon(L, color, priceLabel, zoom) })
      .addTo(map)
      .bindPopup(`
        <div style="font-family:system-ui,sans-serif;min-width:160px;">
          <div style="font-size:15px;font-weight:700;">${city}</div>
          <div style="font-size:13px;color:#475569;">${escapeHtml(result.destinationCountry ?? '')}</div>
          <div style="font-size:20px;font-weight:800;color:#0d1a5c;margin:4px 0;">${price}</div>
          ${rating ? `<span style="background:${color};color:#0f172a;padding:2px 6px;border-radius:4px;font-size:12px;font-weight:600;">${rating}</span>` : ''}
          <div style="font-size:13px;color:#475569;margin-top:6px;">${escapeHtml(result.airline)} · ${result.stops === 0 ? 'Nonstop' : `${result.stops} stop${result.stops !== 1 ? 's' : ''}`}</div>
          ${depDate ? `<div style="font-size:13px;color:#475569;">${depDate}${retDate ? ' – ' + retDate : ''}</div>` : ''}
          <a href="${escapeHtml(main.url)}" target="_blank" rel="${main.isPartner ? 'sponsored ' : ''}noopener noreferrer"
            aria-label="View deal to ${city} for ${price} on ${main.siteName}" class="btn btn-primary" style="width:100%;margin-top:10px;color:#fff;">View deal</a>
          <div style="font-size:12px;color:#475569;text-align:center;margin-top:4px;">${main.siteName}</div>
        </div>
      `, { maxWidth: 220 });

    markersRef.current.push({ marker, color, priceLabel });
  }

  if (destPoints.length > 1) {
    map.fitBounds(L.latLngBounds(destPoints), { padding: [50, 50], animate: false });
  } else if (destPoints.length === 1) {
    map.setView(destPoints[0], 6, { animate: false });
  }
}

export default function MapInner(props: Props) {
  const { results, origin, cabinClass, travelers } = props;
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<LeafletType | null>(null);
  const destMarkersRef = useRef<MarkerEntry[]>([]);
  // Always holds the latest results so the init effect can use them after async load
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });

  // Initialize map once
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    import('leaflet').then((L) => {
      if (!mapRef.current || mapInstanceRef.current) return;

      const map = L.map(mapRef.current!, {
        zoomControl: true,
        scrollWheelZoom: false,
      }).setView([20, 0], 2);

      L.tileLayer(TILE_LIGHT, {
        attribution: '© OpenStreetMap contributors, © CARTO',
        maxZoom: 19,
      }).addTo(map);

      // Origin marker (fixed, set once)
      const originCoords = getAirportCoords(origin);
      if (originCoords) {
        const originIcon = L.divIcon({
          className: '',
          html: `<div style="
            width:14px;height:14px;border-radius:50%;
            background:#fff;
            box-shadow:0 0 0 3px rgba(0,0,0,0.2),0 2px 8px rgba(0,0,0,0.5);
          "></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });
        L.marker(originCoords, { icon: originIcon })
          .addTo(map)
          .bindPopup(`<div style="font-family:system-ui,sans-serif;font-weight:700;">${origin} — Origin</div>`);
      }

      // Resize destination markers on zoom
      map.on('zoomend', () => {
        const zoom = map.getZoom();
        for (const { marker, color, priceLabel } of destMarkersRef.current) {
          marker.setIcon(makeIcon(L, color, priceLabel, zoom));
        }
      });

      leafletRef.current = L;
      mapInstanceRef.current = map;

      // Render whatever results have already arrived (handles race where all
      // results stream in before Leaflet finishes loading)
      if (propsRef.current.results.length > 0) {
        renderMarkers(L, map, propsRef.current, destMarkersRef);
      }
    });

    return () => {
      if (mapInstanceRef.current) {
        (mapInstanceRef.current as { remove: () => void }).remove();
        mapInstanceRef.current = null;
        leafletRef.current = null;
        destMarkersRef.current = [];
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers whenever results change
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapInstanceRef.current;
    if (!L || !map) return; // map not ready yet — init effect handles this case via propsRef
    renderMarkers(L, map, { results, origin, cabinClass, travelers }, destMarkersRef);
  }, [results, origin, cabinClass, travelers]);

  return (
    <div className="isolate rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
      <div ref={mapRef} className="h-64 w-full" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 border-t border-slate-200 text-xs text-slate-600">
        {PINS.map((pin) => (
          <span key={pin.rating} className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: pin.color }} /> {pin.legend}
          </span>
        ))}
      </div>
    </div>
  );
}
