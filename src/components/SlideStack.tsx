import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';

interface SlideStackProps {
  /** Index of the panel in view. Changing it slides the whole track. */
  activeIndex: number;
  panels: readonly ReactNode[];
}

/** Base slide time; jumping across more than one panel gets a little longer. */
const BASE_DURATION_MS = 480;
const EXTRA_DURATION_PER_PANEL_MS = 140;

/**
 * Horizontal "pager": every panel sits side by side on one track and the
 * track slides, so the outgoing screen visibly moves out while the incoming
 * one moves in, like turning a page. Only `transform`/`opacity` animate
 * (GPU-composited), so the motion stays smooth. Panels stay mounted, so each
 * keeps its own scroll position and state. Off-screen panels are `inert`.
 */
export function SlideStack({activeIndex, panels}: SlideStackProps) {
  const previousIndexRef = useRef(activeIndex);
  const [durationMs, setDurationMs] = useState(BASE_DURATION_MS);
  const [isSliding, setIsSliding] = useState(false);

  useLayoutEffect(() => {
    const distance = Math.abs(activeIndex - previousIndexRef.current);
    if (distance === 0) {
      return;
    }
    setDurationMs(
      BASE_DURATION_MS + (distance - 1) * EXTRA_DURATION_PER_PANEL_MS,
    );
    setIsSliding(true);
    previousIndexRef.current = activeIndex;
  }, [activeIndex]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        className={`slide-track flex h-full ${isSliding ? 'is-sliding' : ''}`}
        style={{
          transform: `translate3d(${-activeIndex * 100}%, 0, 0)`,
          transitionDuration: `${durationMs}ms`,
        }}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget) {
            setIsSliding(false);
          }
        }}
      >
        {panels.map((panel, index) => {
          const isActive = index === activeIndex;
          return (
            <div
              // Panels are positional and never reorder.
              key={index}
              inert={!isActive}
              aria-hidden={!isActive}
              className="slide-panel relative h-full w-full shrink-0 overflow-hidden"
              style={{
                opacity: isActive ? 1 : 0.35,
                transitionDuration: `${durationMs}ms`,
              }}
            >
              {panel}
            </div>
          );
        })}
      </div>
    </div>
  );
}
