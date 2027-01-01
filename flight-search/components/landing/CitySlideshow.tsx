'use client';

import { useCallback, useState } from 'react';
import { cityPhotos, photoUrl, pickSlides } from '@/lib/city-photos';

interface Props {
  city: string;
  /** Counts up each time the photos should change. */
  tick: number;
  playing: boolean;
}

export function CitySlideshow({ city, tick, playing }: Props) {
  const [startTick] = useState(tick); // a card added later still starts on its first photo
  const [loaded, setLoaded] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const { load, shown } = pickSlides(cityPhotos(city), { step: tick - startTick, playing, loaded, failed });

  // The server sends the first photos, so they can load or fail before React is listening.
  // Count one that has loaded, and ask again for one that failed to repeat its error event.
  const catchUp = useCallback((img: HTMLImageElement | null) => {
    if (!img?.complete) return;
    if (img.naturalWidth) setLoaded((ids) => [...ids, img.dataset.photo!]);
    else img.src = img.getAttribute('src')!;
  }, []);

  return (
    <span className="relative block aspect-[3/2] rounded-xl overflow-hidden bg-slate-200">
      {load.map((photo) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={photo.id}
          ref={catchUp}
          data-photo={photo.id}
          src={photoUrl(photo.id, 800)}
          srcSet={`${photoUrl(photo.id, 400)} 400w, ${photoUrl(photo.id, 560)} 560w, ${photoUrl(photo.id, 800)} 800w`}
          sizes="(min-width: 1200px) 370px, (min-width: 1024px) 33vw, 50vw"
          alt=""
          loading="lazy"
          onLoad={() => setLoaded((ids) => [...ids, photo.id])}
          onError={() => setFailed((ids) => [...ids, photo.id])}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity ${photo === shown ? 'z-10 opacity-100 duration-700' : 'opacity-0 delay-700 duration-0'}`}
        />
      ))}
      {shown && (
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 truncate bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2 text-[13px] leading-4 font-medium text-white">
          {shown.name}
        </span>
      )}
    </span>
  );
}
