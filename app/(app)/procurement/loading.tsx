/** Skeleton shown while a procurement page loads. Sits under the static header and tabs. */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true" aria-label="Loading">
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
            <div className="h-3 flex-1 rounded bg-sunk" />
            <div className="h-3 w-16 rounded bg-sunk" />
            <div className="h-3 w-16 rounded bg-sunk" />
            <div className="h-5 w-20 rounded-full bg-sunk" />
          </div>
        ))}
      </div>
    </div>
  );
}
