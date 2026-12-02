export type WishlistCategoryFilter = 'All' | 'SUV' | 'Sedan' | 'City';

export const WISHLIST_CATEGORY_FILTERS: readonly WishlistCategoryFilter[] = [
  'All',
  'SUV',
  'Sedan',
  'City',
] as const;

interface WishlistCategoryFilterPillsProps {
  selected: WishlistCategoryFilter;
  counts: Record<WishlistCategoryFilter, number>;
  onSelect: (category: WishlistCategoryFilter) => void;
}

export function WishlistCategoryFilterPills({
  selected,
  counts,
  onSelect,
}: WishlistCategoryFilterPillsProps) {
  return (
    <div
      role="group"
      aria-label="Filter wishlist by category"
      className="no-scrollbar -mx-4 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 py-0.5"
    >
      {WISHLIST_CATEGORY_FILTERS.map((category) => {
        const isSelected = selected === category;
        return (
          <button
            key={category}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(category)}
            className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-full border px-3 py-2 text-[13px] leading-none tabular-nums transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#222222]/25 min-[390px]:px-3.5 min-[390px]:text-[13.5px] ${
              isSelected
                ? 'border-[#d4d4d4] bg-[#f2f2f2] font-semibold text-[#222222]'
                : 'border-[#dddddd] bg-white font-medium text-[#484848] hover:border-[#b0b0b0] hover:text-[#222222]'
            }`}
          >
            {category} ({counts[category]})
          </button>
        );
      })}
    </div>
  );
}
