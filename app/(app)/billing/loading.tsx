/** Skeleton shown while a billing route loads. Mirrors the list layout so nothing jumps. */
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-7xl animate-pulse flex-col gap-6" aria-busy="true" aria-label="Loading billing">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <div className="h-8 w-40 rounded-md bg-sunk" />
          <div className="h-4 w-64 rounded bg-sunk" />
        </div>
        <div className="h-9 w-32 rounded-md bg-sunk" />
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 bg-surface px-5 py-4">
            <div className="h-3 w-20 rounded bg-sunk" />
            <div className="h-6 w-28 rounded bg-sunk" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface">
        <div className="h-10 border-b border-line bg-sunk/60" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-line px-4 py-4 last:border-0">
            <div className="h-3 w-24 rounded bg-sunk" />
            <div className="h-3 flex-1 rounded bg-sunk" />
            <div className="h-3 w-20 rounded bg-sunk" />
            <div className="h-5 w-16 rounded-full bg-sunk" />
          </div>
        ))}
      </div>
    </div>
  );
}
