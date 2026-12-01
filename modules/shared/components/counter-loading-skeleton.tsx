import { Skeleton } from "@/components/ui/skeleton";

export function CounterPageLoadingSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">Loading page</span>
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-7 w-48 rounded-none" />
          <Skeleton className="h-4 w-64 max-w-full rounded-none" />
        </div>
        <Skeleton className="h-10 w-32 shrink-0 rounded-none" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <div
            key={card}
            className="space-y-4 border border-border bg-card p-5"
          >
            <Skeleton className="h-4 w-28 rounded-none" />
            <Skeleton className="h-8 w-20 rounded-none" />
            <Skeleton className="h-3 w-36 max-w-full rounded-none" />
          </div>
        ))}
      </div>
      <div className="space-y-5 border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-5 w-40 rounded-none" />
          <Skeleton className="h-9 w-28 rounded-none" />
        </div>
        <div className="space-y-4">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="flex items-center gap-4 border-b border-border pb-4 last:border-0"
            >
              <Skeleton className="h-9 w-9 shrink-0 rounded-none" />
              <Skeleton className="h-4 min-w-0 flex-1 rounded-none" />
              <Skeleton className="hidden h-4 w-24 rounded-none sm:block" />
              <Skeleton className="h-4 w-16 shrink-0 rounded-none" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CounterShellLoadingSkeleton() {
  return (
    <div
      aria-busy="true"
      className="relative flex min-h-screen w-full bg-background text-foreground"
    >
      <span className="sr-only">Loading counter workspace</span>
      <div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-60 h-1.5 bg-[#ffd100]"
      />
      <aside
        aria-hidden="true"
        className="dark fixed top-1.5 bottom-0 left-0 z-50 hidden w-[72px] flex-col border-r border-border bg-background p-3 lg:flex"
      >
        <div className="mb-6 flex h-11 items-center justify-center border-b border-border pb-3">
          <Skeleton className="h-9 w-9 rounded-none" />
        </div>
        <div className="space-y-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <Skeleton key={item} className="h-10 w-full rounded-none" />
          ))}
        </div>
      </aside>
      <div className="afix-grid-bg flex min-h-screen min-w-0 flex-1 flex-col lg:ml-[72px]">
        <header
          aria-hidden="true"
          className="fixed inset-x-0 top-1.5 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-3 sm:px-6 lg:sticky lg:inset-x-auto"
        >
          <Skeleton className="h-9 w-44 max-w-[45%] rounded-none" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-9 w-36 rounded-none" />
            <Skeleton className="h-9 w-9 rounded-none sm:w-32" />
          </div>
        </header>
        <div className="h-14 shrink-0 lg:hidden" aria-hidden="true" />
        <main className="flex-1 p-4 sm:p-6 print:p-0">
          <CounterPageLoadingSkeleton />
        </main>
      </div>
    </div>
  );
}
