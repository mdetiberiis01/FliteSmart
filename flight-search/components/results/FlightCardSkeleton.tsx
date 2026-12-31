export function FlightRowSkeleton() {
  return (
    <div className="panel flex animate-pulse" aria-hidden="true">
      <div className="flex-1 p-5 space-y-4">
        <div className="h-4 w-36 rounded bg-slate-200" />
        {[0, 1].map((i) => (
          <div key={i} className="flex gap-3">
            <div className="w-8 h-8 rounded-md bg-slate-200" />
            <div className="space-y-2 flex-1">
              <div className="h-4 w-2/5 rounded bg-slate-200" />
              <div className="h-3 w-1/4 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden sm:flex w-48 flex-col justify-center gap-3 p-5 border-l border-slate-200">
        <div className="h-7 w-20 rounded bg-slate-200" />
        <div className="h-11 rounded-lg bg-slate-200" />
      </div>
    </div>
  );
}
