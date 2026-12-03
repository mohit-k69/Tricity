import {ExternalLink, FileText} from 'lucide-react';
import type {ChatCitation} from '../../types/chat';

/** Policy / listing sources the answer is based on. */
export function Citations({citations}: {citations: readonly ChatCitation[]}) {
  return (
    <div className="mt-3">
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-secondary">
        Sources
      </p>
      <ul aria-label="Sources" className="mt-1.5 flex flex-wrap gap-1.5">
        {citations.map((citation) => {
          const body = (
            <>
              <FileText
                className="h-[12px] w-[12px] shrink-0 text-brand"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <span className="truncate">{citation.title}</span>
              {citation.url ? (
                <ExternalLink
                  className="h-[11px] w-[11px] shrink-0 text-ink-secondary"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              ) : null}
            </>
          );
          const className =
            'flex max-w-full items-center gap-1.5 rounded-full bg-surface-pill px-2.5 py-1.5 text-[12px] font-medium leading-none text-ink-primary';
          return (
            <li key={`${citation.title}|${citation.url ?? ''}`} className="min-w-0 max-w-full">
              {citation.url ? (
                <a
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={citation.snippet ?? citation.title}
                  className={`${className} transition-colors duration-150 hover:bg-surface-pill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-primary/25`}
                >
                  {body}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : (
                <span className={className} title={citation.snippet ?? citation.title}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
