'use client';

import { useId, useState } from 'react';
import { BedDouble, ChevronDown, Star } from 'lucide-react';
import { SearchResult } from '@/types/search';
import { Hotel, StayResult } from '@/types/stay';
import { useReturnLeg } from '@/hooks/useReturnLeg';
import { tripTotal } from '@/lib/hotels/totals';
import { formatPrice } from '@/lib/utils/format-price';
import { DealLinks } from './DealLinks';
import { FlightLegs, formatLegDate } from './FlightLegs';

interface Props {
  result: StayResult;
  cabinClass?: string;
  /** Shows the other hotels without being asked. */
  showHotels: boolean;
}

export function StayRow(props: Props) {
  const { flight } = props.result;
  return flight ? <ComboRow {...props} flight={flight} /> : <RowBody {...props} />;
}

function ComboRow({ flight, ...props }: Props & { flight: SearchResult }) {
  // Looking up the return flight can change the fare, and so the total.
  const returnState = useReturnLeg(flight, props.cabinClass);
  return <RowBody {...props} flight={flight} returnState={returnState} />;
}

interface BodyProps extends Props {
  flight?: SearchResult;
  returnState?: ReturnType<typeof useReturnLeg>;
}

function RowBody({ result, cabinClass, showHotels, flight, returnState }: BodyProps) {
  const { hotels, rooms, nights, travelers, currency } = result;
  const [chosen, setChosen] = useState<string>();
  const [openChoice, setOpenChoice] = useState<boolean>();
  const listId = useId();
  const open = openChoice ?? showHotels;
  const hotel = hotels.find((h) => h.token === chosen) ?? hotels[0];
  const fare = returnState?.price ?? 0;
  const totalWith = (h: Hotel) => tripTotal(h, rooms, fare, flight ? travelers : 0);
  const city = result.destinationCity || result.destination;
  const people = travelers === 1 ? '1 traveler' : `${travelers} travelers`;
  const stay = `${nights} night${nights !== 1 ? 's' : ''}, ${rooms} room${rooms !== 1 ? 's' : ''}`;
  const taxes = hotel.taxesIncluded ? 'taxes and fees included' : flight ? 'hotel taxes may be extra' : 'taxes may be extra';

  return (
    <article className="panel hover:border-slate-400 transition-colors">
      <div className="flex flex-col sm:flex-row">
        <div className="flex-1 min-w-0 p-4 sm:p-5">
          {flight && returnState && (
            <div className="mb-4 pb-4 border-b border-slate-200">
              <p className="mb-2 text-[15px] text-slate-600">
                <span className="font-semibold text-slate-900">{city}</span>
                {result.destinationCountry && `, ${result.destinationCountry}`}
              </p>
              <FlightLegs result={flight} returnState={returnState} oneWay={false} />
            </div>
          )}
          <div className="flex gap-3 sm:gap-4">
            <HotelPhoto key={hotel.token} url={hotel.imageUrl} />
            <div className="min-w-0">
              <h3 className="text-base leading-6 font-semibold text-slate-900">{hotel.name}</h3>
              {!flight && (
                <p className="text-sm text-slate-600">{[city, result.destinationCountry].filter(Boolean).join(', ')}</p>
              )}
              <HotelFacts hotel={hotel} />
              <p className="mt-1.5 text-sm font-medium text-slate-900">{formatLegDate(result.checkIn)} – {formatLegDate(result.checkOut)}</p>
              <p className="text-[13px] leading-5 text-slate-600">{stay}</p>
            </div>
          </div>
          {hotels.length > 1 && (
            <button
              type="button"
              onClick={() => setOpenChoice(!open)}
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              className="mt-3 -mb-1 h-8 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline underline-offset-2"
            >
              More hotels for these dates
              <ChevronDown className={`w-4 h-4 ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-col justify-center gap-3 sm:w-56 p-4 sm:p-5 border-t sm:border-t-0 sm:border-l border-slate-200">
          <div aria-live="polite">
            <p className="text-2xl leading-8 font-bold text-slate-900 tabular-nums">{formatPrice(totalWith(hotel), currency)}</p>
            <p className="text-[13px] leading-5 text-slate-600">total for {people}, {taxes}</p>
            <dl className="mt-2 text-[13px] leading-5 text-slate-600 tabular-nums">
              {flight && (
                <PriceLine label={travelers > 1 ? `Flights, ${formatPrice(fare, currency)} × ${travelers}` : 'Flight'} value={formatPrice(fare * travelers, currency)} />
              )}
              {(flight || rooms > 1) && (
                <PriceLine label={rooms > 1 ? `Hotel, ${formatPrice(hotel.stayPrice, currency)} × ${rooms}` : 'Hotel'} value={formatPrice(hotel.stayPrice * rooms, currency)} />
              )}
            </dl>
            {hotel.nightlyPrice !== undefined && (
              <p className="text-[13px] leading-5 text-slate-600">{formatPrice(hotel.nightlyPrice, currency)} a night{rooms > 1 && ' per room'} before taxes</p>
            )}
          </div>
          {flight && returnState && (
            <DealLinks
              result={{ ...flight, price: fare, returnLeg: returnState.returnLeg }}
              cabinClass={cabinClass}
              travelers={travelers}
              label="View flight"
            />
          )}
          <div className="text-center">
            <a
              href={hotel.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`View hotel: ${hotel.name}, ${city}, on Google Hotels`}
              className="btn btn-primary w-full"
            >
              View hotel
            </a>
            <p className="mt-1 text-xs text-slate-600">Google Hotels</p>
          </div>
          {flight && <p className="text-xs text-center text-slate-600">You book the flight and hotel separately.</p>}
        </div>
      </div>

      {hotels.length > 1 && open && (
        <ul id={listId} className="border-t border-slate-200 divide-y divide-slate-200 px-4 sm:px-5">
          {hotels.map((h) => {
            const selected = h.token === hotel.token;
            return (
              <li key={h.token} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{h.name}</p>
                  <HotelFacts hotel={h} />
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[15px] leading-5 font-semibold text-slate-900 tabular-nums">{formatPrice(totalWith(h), currency)}</p>
                    <p className="text-xs text-slate-600">
                      {flight ? 'with flight' : 'total'}
                      {!h.taxesIncluded && <span className="block">taxes may be extra</span>}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${selected ? 'Selected' : 'Select'} ${h.name}`}
                    onClick={() => setChosen(h.token)}
                    className="choice w-[84px] h-11 sm:h-10"
                  >
                    {selected ? 'Selected' : 'Select'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

function PriceLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function HotelFacts({ hotel }: { hotel: Hotel }) {
  if (!hotel.stars && !hotel.rating) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 text-[13px] leading-5 text-slate-600">
      {hotel.stars && <span>{hotel.stars}-star hotel</span>}
      {hotel.rating && (
        <span className="inline-flex items-center gap-1">
          <Star className="w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
          <span className="sr-only">Guest rating </span>
          {hotel.rating.toFixed(1)}
          {hotel.reviews !== undefined && ` (${hotel.reviews.toLocaleString('en-US')})`}
          <span className="sr-only"> from guest reviews</span>
        </span>
      )}
    </p>
  );
}

function HotelPhoto({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="w-24 h-24 sm:w-32 sm:h-28 shrink-0 overflow-hidden rounded-lg bg-brand-50 grid place-items-center text-brand-light">
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="w-full h-full object-cover" />
      ) : (
        <BedDouble className="w-8 h-8" aria-hidden="true" />
      )}
    </div>
  );
}
