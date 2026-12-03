/** Placeholder while a carousel's cars load (same size as a compact card). */
export function CarCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="w-[clamp(154px,40vw,172px)] shrink-0 select-none animate-pulse"
    >
      <div className="aspect-square w-full rounded-[20px] bg-surface-placeholder" />
      <div className="mt-2.5 flex flex-col gap-1.5 px-0.5">
        <div className="h-[13px] w-[68%] rounded-full bg-surface-skeleton" />
        <div className="h-[11px] w-[82%] rounded-full bg-surface-pill" />
        <div className="mt-0.5 h-[12px] w-[46%] rounded-full bg-surface-skeleton" />
      </div>
      <div className="mt-2 h-9 w-full rounded-full bg-surface-pill" />
    </div>
  );
}

/** Placeholder while a list page loads (same size as a list card). */
export function CarListCardSkeleton() {
  return (
    <div aria-hidden="true" className="w-full select-none animate-pulse">
      <div className="aspect-[16/10] w-full rounded-[22px] bg-surface-placeholder" />
      <div className="mt-3 flex flex-col gap-2 px-0.5">
        <div className="flex justify-between gap-3">
          <div className="h-[15px] w-[48%] rounded-full bg-surface-skeleton" />
          <div className="h-[15px] w-[22%] rounded-full bg-surface-skeleton" />
        </div>
        <div className="h-[12px] w-[52%] rounded-full bg-surface-pill" />
      </div>
      <div className="mt-3 h-11 w-full rounded-2xl bg-surface-pill" />
    </div>
  );
}
