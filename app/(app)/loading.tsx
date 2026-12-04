export default function AppLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading page…</span>

      <div className="animate-pulse space-y-3">
        <div className="h-6 w-28 rounded-full bg-orange-100" />
        <div className="h-10 w-56 rounded-xl bg-orange-100/80" />
        <div className="h-5 w-full max-w-md rounded-lg bg-orange-100/60" />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-2xl border border-orange-100 bg-white"
          />
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="h-72 animate-pulse rounded-2xl border border-orange-100 bg-white lg:col-span-2" />
        <div className="h-72 animate-pulse rounded-2xl border border-orange-100 bg-white" />
      </div>
    </div>
  );
}
