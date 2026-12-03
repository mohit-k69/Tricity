import {ArrowUpDown, ChevronLeft, ChevronRight} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {useCars} from '../hooks/useCars';
import type {Car, CarCityFilter, CarSortOption} from '../types/car';
import {CAR_SORT_OPTIONS, pageCount} from '../utils/carFormat';
import {cardEnterDelay} from '../utils/listMotion';
import {InventoryEmpty, InventoryError} from './InventoryStates';
import {SortSheet} from './SortSheet';
import {VehicleCard} from './VehicleCard';
import {VehicleListCardSkeleton} from './VehicleCardSkeleton';

interface VehicleListProps {
  city: CarCityFilter;
  /** Used in the empty state, e.g. "Panchkula". */
  placeName: string;
  sort: CarSortOption;
  onSortChange: (sort: CarSortOption) => void;
  onBookTestDrive: (car: Car) => void;
}

export const LIST_PAGE_SIZE = 12;
const SKELETON_COUNT = 3;

/**
 * Vertical list of full-width cards with a result count, a sort control and
 * a pager. Filtering, sorting and paging all happen in Postgres.
 * Remount it (key) per city so each city starts on page 1.
 */
export function VehicleList({
  city,
  placeName,
  sort,
  onSortChange,
  onBookTestDrive,
}: VehicleListProps) {
  // The page belongs to one sort order: a new order (from any list) starts on page 1.
  const [paging, setPaging] = useState({sort, page: 0});
  const page = paging.sort === sort ? paging.page : 0;
  const setPage = (next: number) => setPaging({sort, page: next});
  const [isSortOpen, setIsSortOpen] = useState(false);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const {data, isPending, isError, isFetching, isPlaceholderData, refetch} = useCars({
    city,
    page,
    pageSize: LIST_PAGE_SIZE,
    sort,
  });

  // The list re-enters (top-to-bottom fade) whenever a new city / sort / page
  // is shown. Only re-key once its rows have arrived: while the old page is
  // dimmed as a placeholder it keeps its key, so it doesn't animate twice.
  const requestedKey = `${city}|${sort}|${page}`;
  const [shownKey, setShownKey] = useState(requestedKey);
  if (data && !isPlaceholderData && shownKey !== requestedKey) {
    setShownKey(requestedKey);
  }

  const total = data?.total ?? 0;
  const pages = pageCount(total, LIST_PAGE_SIZE);

  // Cars removed since this page was opened can leave us past the end.
  useEffect(() => {
    if (data && !isPlaceholderData && page > pages - 1) setPage(pages - 1);
  }, [data, isPlaceholderData, page, pages]);

  const sortLabel =
    CAR_SORT_OPTIONS.find((option) => option.value === sort)?.shortLabel ?? 'Recently added';

  const scrollToTop = () => {
    const scroller = rootRef.current?.closest<HTMLElement>('[data-scroll-container]');
    scroller?.scrollTo({top: 0, behavior: 'smooth'});
  };

  const closeSort = () => {
    setIsSortOpen(false);
    sortButtonRef.current?.focus({preventScroll: true});
  };

  const handleSelectSort = (next: CarSortOption) => {
    closeSort();
    if (next === sort) {
      return;
    }
    onSortChange(next);
    // Show the new order from its first result.
    scrollToTop();
  };

  const goToPage = (next: number) => {
    setPage(Math.min(Math.max(0, next), pages - 1));
    scrollToTop();
  };

  if (isPending) {
    return (
      <div aria-busy="true" className="flex flex-col gap-7 px-4 pt-[52px]">
        <span className="sr-only">Loading cars</span>
        {Array.from({length: SKELETON_COUNT}, (_, index) => (
          <VehicleListCardSkeleton key={index} />
        ))}
      </div>
    );
  }

  if (isError && !data) {
    return <InventoryError onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  const cars = data?.cars ?? [];
  if (total === 0 && cars.length === 0) {
    return <InventoryEmpty placeName={placeName} />;
  }

  return (
    <div ref={rootRef}>
      <div className="flex items-center justify-between gap-3 px-4 pb-3">
        <p className="text-[13.5px] font-medium text-ink-secondary" aria-live="polite">
          {total} {total === 1 ? 'car' : 'cars'}
        </p>
        <button
          ref={sortButtonRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isSortOpen}
          onClick={() => setIsSortOpen(true)}
          className={`flex min-h-[40px] max-w-[62%] items-center gap-1.5 rounded-full border px-3.5 text-[13px] leading-none transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25 ${
            sort === 'latest'
              ? 'border-border-subtle bg-white font-medium text-ink-primary hover:border-[#b0b0b0]'
              : 'border-brand/40 bg-brand/[0.07] font-semibold text-brand'
          }`}
        >
          <ArrowUpDown
            className="h-[14px] w-[14px] shrink-0"
            strokeWidth={2.2}
            aria-hidden="true"
          />
          <span className="truncate">
            <span className="sr-only">Sort: </span>
            {sort === 'latest' ? 'Sort' : sortLabel}
          </span>
        </button>
      </div>

      <ul
        key={shownKey}
        aria-busy={isPlaceholderData}
        className={`flex flex-col gap-7 px-4 transition-opacity duration-150 ${
          isPlaceholderData ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {cars.map((car, index) => (
          <li
            key={car.id}
            className="animate-card-enter"
            style={{animationDelay: `${cardEnterDelay(index)}ms`}}
          >
            <VehicleCard car={car} layout="list" onBookTestDrive={onBookTestDrive} />
          </li>
        ))}
      </ul>

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-3 px-4">
          <PagerButton
            direction="previous"
            disabled={page === 0 || isPlaceholderData}
            onClick={() => goToPage(page - 1)}
          />
          <p
            className="text-[13.5px] font-medium tabular-nums text-ink-secondary"
            aria-live="polite"
          >
            Page {page + 1} of {pages}
          </p>
          <PagerButton
            direction="next"
            disabled={page >= pages - 1 || isPlaceholderData}
            onClick={() => goToPage(page + 1)}
          />
        </nav>
      ) : null}

      <SortSheet isOpen={isSortOpen} value={sort} onSelect={handleSelectSort} onClose={closeSort} />
    </div>
  );
}

function PagerButton({
  direction,
  disabled,
  onClick,
}: {
  direction: 'previous' | 'next';
  disabled: boolean;
  onClick: () => void;
}) {
  const isPrevious = direction === 'previous';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex min-h-[40px] items-center gap-1 rounded-full border border-border-subtle bg-white px-3.5 text-[13.5px] font-semibold text-ink-primary transition-all duration-150 hover:border-[#b0b0b0] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25"
    >
      {isPrevious ? <ChevronLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /> : null}
      {isPrevious ? 'Previous' : 'Next'}
      {isPrevious ? null : (
        <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
      )}
    </button>
  );
}
