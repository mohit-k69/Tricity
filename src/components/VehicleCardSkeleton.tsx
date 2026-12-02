export function VehicleCardSkeleton() {
  return (
    <article
      aria-label="Vehicle listing placeholder"
      className="w-[168px] shrink-0 select-none"
    >
      {/* Square 1:1 image placeholder */}
      <div
        aria-hidden="true"
        className="aspect-square w-full rounded-[20px] bg-[#efefef]"
      />

      {/* Reserved metadata space: name + rating, details, price */}
      <div className="mt-2.5 flex flex-col gap-1.5 px-0.5" aria-hidden="true">
        <div className="flex items-center justify-between gap-2">
          <div className="h-[13px] w-[68%] rounded-full bg-[#e9e9e9]" />
          <div className="h-[12px] w-[28px] shrink-0 rounded-full bg-[#efefef]" />
        </div>
        <div className="h-[11px] w-[82%] rounded-full bg-surface-pill" />
        <div className="mt-0.5 h-[12px] w-[46%] rounded-full bg-[#e9e9e9]" />
      </div>
    </article>
  );
}
