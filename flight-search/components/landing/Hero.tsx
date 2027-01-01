import { CITY_PHOTOS, photoUrl } from '@/lib/city-photos';

// Phones show all six, small enough to keep the Search button on the first screen. Tablets show three, desktops four.
const VIEWS = [CITY_PHOTOS.Bali[0], CITY_PHOTOS.Dubai[0], CITY_PHOTOS.Paris[0], CITY_PHOTOS.Tokyo[0], CITY_PHOTOS.Barcelona[0], CITY_PHOTOS.London[0]];

/** The brand picture: a row of cabin windows, each looking out on somewhere to go. */
function CabinWindows() {
  return (
    <div aria-hidden="true" className="flex gap-2.5 md:gap-3 lg:gap-5 shrink-0 my-4 md:my-0 md:pb-7">
      {VIEWS.map((view, i) => (
        <span
          key={view.id}
          className={`flex-1 max-w-24 md:max-w-none md:flex-none md:w-24 lg:w-[116px] aspect-[5/7] rounded-[40%/30%] p-1 md:p-[5px] lg:p-2 bg-[#dfe6ff] shadow-[inset_0_-6px_12px_rgba(16,32,120,0.25)] ${i > 3 ? 'md:hidden' : i === 3 ? 'md:hidden lg:block' : ''}`}
        >
          {/* The sky behind shows while a photo loads, or if it can't. */}
          <span className="block w-full h-full overflow-hidden rounded-[38%/28%] bg-gradient-to-b from-[#7fb2ff] to-[#dcebff] ring-2 ring-[#102078]/35">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(view.id, 200, 280)} alt="" loading={i > 2 ? 'lazy' : undefined} className="w-full h-full object-cover" />
          </span>
        </span>
      ))}
    </div>
  );
}

export function Hero({ children }: { children: React.ReactNode }) {
  return (
    <section className="bg-brand text-white">
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 pt-4 md:pt-14 pb-10 md:pb-16">
        <div className="md:flex items-end justify-between gap-8">
          <div className="md:pb-9">
            <h1 className="text-[40px] md:text-[48px] lg:text-[60px] leading-[1.02] font-extrabold tracking-[-0.03em] text-balance">
              Find the cheapest time to fly
            </h1>
            <p className="mt-3 md:mt-4 text-base md:text-lg max-w-[46ch]">
              Search flexible dates and see how each fare compares with the past year.
            </p>
          </div>
          <CabinWindows />
        </div>
        <div className="bg-white text-slate-900 rounded-xl p-3 md:p-4">{children}</div>
      </div>
    </section>
  );
}
