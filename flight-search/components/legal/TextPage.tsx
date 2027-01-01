import { Nav } from '@/components/ui/Nav';
import { Footer } from '@/components/ui/Footer';

/** A page that is mostly reading: About, Privacy and Terms. */
export function TextPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      <Nav />
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 md:px-6 py-10 md:py-14">
        <h1 className="text-3xl md:text-4xl font-bold text-navy tracking-tight">{title}</h1>
        {updated && <p className="mt-2 text-[15px] text-slate-600">Last updated {updated}</p>}
        <div className="mt-6 max-w-[68ch] space-y-4 text-base leading-7 text-slate-700 [&_h2]:pt-5 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-navy [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_a:not(.btn)]:font-medium [&_a:not(.btn)]:text-brand [&_a:not(.btn)]:underline [&_a:not(.btn)]:underline-offset-2">
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}
