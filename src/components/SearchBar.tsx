import {Search, X} from 'lucide-react';
import {useRef} from 'react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export function SearchBar({value, onChange}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleContainerClick = () => {
    inputRef.current?.focus();
  };

  const handleClear = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <div
      onClick={handleContainerClick}
      className="group flex min-h-[54px] w-full cursor-text items-center gap-3 rounded-full border border-border-subtle/85 bg-white pl-4 pr-2 shadow-airbnb-search transition-shadow duration-150 focus-within:border-[#c8c8c8] focus-within:shadow-airbnb-search-focus"
    >
      <Search
        className="h-[19px] w-[19px] shrink-0 text-ink-primary"
        strokeWidth={2.35}
        aria-hidden="true"
      />

      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search cars or locations"
        aria-label="Search cars or locations"
        autoComplete="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent py-3 text-[14px] font-semibold leading-5 text-ink-primary placeholder:font-medium placeholder:text-ink-secondary focus:outline-none"
      />

      {value.length > 0 ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary transition-colors duration-150 hover:bg-surface-pill hover:text-ink-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/20"
        >
          <X className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
        </button>
      ) : (
        <span className="w-2 shrink-0" aria-hidden="true" />
      )}
    </div>
  );
}
