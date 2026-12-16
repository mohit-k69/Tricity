import type {ReactNode} from 'react';
import {
  clampHeadingLevel,
  resolveAgentName,
  uniqueKeys,
  type HeadingLevel,
} from '../../../utils/rizzWelcome';
import styles from './RizzWelcome.module.css';

/**
 * RizzWelcome: a card-style welcome (empty-state) screen for the Rizz chat,
 * with a greeting and a list of option cards. The live chat screen uses
 * `ChatEmptyState`; this is the alternative from the Tricitycars repo.
 *
 * UI only: selecting an option calls `onSelect(id)`. Nothing here talks to the
 * backend; the parent chat screen decides what each option does.
 */

export type RizzOptionId = 'car-discovery' | 'manage-appointments' | 'trade-in' | 'financing';

/** One option card. `Id` defaults to the built-in ids but can be any string. */
export interface RizzOption<Id extends string = RizzOptionId> {
  id: Id;
  title: string;
  hint?: string;
  icon?: ReactNode;
  /** Shows the option but ignores clicks, e.g. for a feature that is not live yet. */
  disabled?: boolean;
}

const iconProps = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: 'false',
} as const;

const CarIcon = () => (
  <svg {...iconProps}>
    <path d="M5 16V11l2-5h10l2 5v5" />
    <path d="M3 16h18v2H3z" />
    <circle cx="7.5" cy="13" r="1" />
    <circle cx="16.5" cy="13" r="1" />
  </svg>
);

const CalendarIcon = () => (
  <svg {...iconProps}>
    <rect x="3.5" y="5" width="17" height="15" rx="2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

const SwapIcon = () => (
  <svg {...iconProps}>
    <path d="M7 7h12l-3-3M17 17H5l3 3" />
  </svg>
);

const WalletIcon = () => (
  <svg {...iconProps}>
    <rect x="3" y="6" width="18" height="13" rx="2" />
    <path d="M16 12.5h2M3 9h18" />
  </svg>
);

const SparkleIcon = () => (
  <svg {...iconProps} width={26} height={26}>
    <path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6z" />
    <path d="M18 3v4M16 5h4" />
  </svg>
);

const ChevronIcon = () => (
  <svg {...iconProps} width={16} height={16}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/**
 * The built-in options. Frozen so that no caller can change the shared list
 * for every other screen that uses it; copy it to customise.
 */
export const DEFAULT_RIZZ_OPTIONS: ReadonlyArray<Readonly<RizzOption>> = Object.freeze([
  Object.freeze({
    id: 'car-discovery',
    title: 'Start car discovery journey',
    hint: 'Find the right car for you',
    icon: <CarIcon />,
  }),
  Object.freeze({
    id: 'manage-appointments',
    title: 'Manage appointments',
    hint: 'Book, cancel or reschedule',
    icon: <CalendarIcon />,
  }),
  Object.freeze({
    id: 'trade-in',
    title: 'Value my trade-in',
    hint: 'Get an estimate for your car',
    icon: <SwapIcon />,
  }),
  Object.freeze({
    id: 'financing',
    title: 'Financing & offers',
    hint: 'EMIs, loans and deals',
    icon: <WalletIcon />,
  }),
]);

export interface RizzWelcomeProps<Id extends string = RizzOptionId> {
  /** Name shown in "Hi, I'm …". Blank values fall back to "Rizz". */
  agentName?: string;
  /** Line under the greeting. Pass "" to hide it. */
  subtitle?: string;
  /** The option cards. Defaults to `DEFAULT_RIZZ_OPTIONS`. */
  options?: ReadonlyArray<RizzOption<Id>>;
  /** Called with the id of the option the user picked. */
  onSelect?: (id: Id) => void;
  /** Disables every option, e.g. while the first message is being sent. */
  disabled?: boolean;
  /** Heading level for the greeting. Use 2 or lower if the page has its own <h1>. */
  headingLevel?: HeadingLevel;
  className?: string;
}

export function RizzWelcome<Id extends string = RizzOptionId>({
  agentName,
  subtitle = 'How can I help you today?',
  options,
  onSelect,
  disabled = false,
  headingLevel = 1,
  className,
}: RizzWelcomeProps<Id>) {
  const name = resolveAgentName(agentName);
  // TypeScript infers `Id` from `options`, so with no options it stays the
  // built-in `RizzOptionId` and the defaults match it.
  const list = (options ?? DEFAULT_RIZZ_OPTIONS) as ReadonlyArray<RizzOption<Id>>;
  const keys = uniqueKeys(list.map((option) => option.id));
  const Heading = `h${clampHeadingLevel(headingLevel)}` as const;

  return (
    <section
      className={className ? `${styles.root} ${className}` : styles.root}
      aria-label={`${name} welcome`}
    >
      <div className={styles.badge} aria-hidden="true">
        <SparkleIcon />
      </div>
      <Heading className={styles.title}>Hi, I&rsquo;m {name}</Heading>
      {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}

      {list.length > 0 ? (
        <ul className={styles.options}>
          {list.map((option, index) => (
            <li key={keys[index]}>
              <button
                type="button"
                className={styles.option}
                disabled={disabled || Boolean(option.disabled)}
                onClick={() => onSelect?.(option.id)}
              >
                {option.icon ? (
                  <span className={styles.optionIcon} aria-hidden="true">
                    {option.icon}
                  </span>
                ) : null}
                <span className={styles.optionText}>
                  <span className={styles.optionTitle}>{option.title}</span>
                  {option.hint ? <span className={styles.optionHint}>{option.hint}</span> : null}
                </span>
                <span className={styles.chevron} aria-hidden="true">
                  <ChevronIcon />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export default RizzWelcome;
