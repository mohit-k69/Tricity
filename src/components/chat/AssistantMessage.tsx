import type {Car} from '../../types/car';
import type {ChatCitation} from '../../types/chat';
import {parseReply, type TextSpan} from '../../utils/chatText';
import {cardEnterDelay} from '../../utils/listMotion';
import {CarCard} from '../cars/CarCard';
import {AssistantAvatar} from './AssistantAvatar';
import {Citations} from './Citations';

/** A Rizz AI reply: formatted text, then any recommended cars and sources. */
export function AssistantMessage({
  text,
  cars,
  citations,
  onBookTestDrive,
}: {
  text: string;
  cars: readonly Car[];
  citations: readonly ChatCitation[];
  onBookTestDrive: (car: Car) => void;
}) {
  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <p className="sr-only">Rizz AI:</p>
        <ReplyText text={text} />

        {cars.length > 0 ? (
          // Same compact card as the Explore carousels; bleeds to the screen edge.
          <div
            role="region"
            aria-label="Recommended cars"
            className="carousel-touch no-scrollbar -mr-4 mt-3.5 flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity pb-1 pr-4"
          >
            {cars.map((car, index) => (
              <CarCard
                key={car.id}
                car={car}
                onBookTestDrive={onBookTestDrive}
                className="animate-card-enter"
                style={{animationDelay: `${cardEnterDelay(index)}ms`}}
              />
            ))}
          </div>
        ) : null}

        {citations.length > 0 ? <Citations citations={citations} /> : null}
      </div>
    </div>
  );
}

function Spans({spans}: {spans: readonly TextSpan[]}) {
  return (
    <>
      {spans.map((span, index) =>
        span.bold ? (
          <strong key={index} className="font-semibold">
            {span.text}
          </strong>
        ) : (
          <span key={index}>{span.text}</span>
        ),
      )}
    </>
  );
}

/** The reply text with light formatting (paragraphs, lists, bold). */
function ReplyText({text}: {text: string}) {
  return (
    <div className="flex flex-col gap-2.5 break-words text-[14.5px] leading-relaxed text-ink-primary">
      {parseReply(text).map((block, index) => {
        if (block.type === 'paragraph') {
          return (
            <p key={index} className="whitespace-pre-wrap">
              <Spans spans={block.spans} />
            </p>
          );
        }
        const List = block.ordered ? 'ol' : 'ul';
        return (
          <List
            key={index}
            className={`flex flex-col gap-1 pl-5 ${block.ordered ? 'list-decimal' : 'list-disc'} marker:text-ink-secondary`}
          >
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="pl-0.5">
                <Spans spans={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
