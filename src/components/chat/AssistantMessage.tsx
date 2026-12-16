import type {Car} from '../../types/car';
import type {ChatBookingAction, ChatCitation, ChatReplySections} from '../../types/chat';
import {assistantLayout, parseReply, parseSpans, type TextSpan} from '../../utils/chatText';
import {cardEnterDelay} from '../../utils/listMotion';
import {CarCard} from '../cars/CarCard';
import {AssistantAvatar} from './AssistantAvatar';
import {ChatBookingPanel} from './ChatBookingPanel';
import {Citations} from './Citations';

const TEXT_CLASS = 'break-words text-[14.5px] leading-relaxed text-ink-primary';

/**
 * A Rizz reply, card-first: a one-line opener, the recommended cars right
 * below it, then the comparison / follow-up question, then sources. Replies
 * without cars read as plain formatted text.
 */
export function AssistantMessage({
  text,
  intro,
  followUp,
  cars,
  citations,
  bookingAction,
  messageId,
  onBookTestDrive,
  onShowMessage,
  onAsk,
  onBookingOutcome,
}: ChatReplySections & {
  text: string;
  cars: readonly Car[];
  citations: readonly ChatCitation[];
  /** A booking the customer asked for in words: shows the secure panel below. */
  bookingAction?: ChatBookingAction;
  messageId: string;
  onBookTestDrive: (car: Car) => void;
  onShowMessage: (text: string, tone?: 'success') => void;
  /** Sends a message to Rizz, as if the customer typed it. */
  onAsk: (text: string) => void;
  onBookingOutcome: (outcome: string) => void;
}) {
  const layout = assistantLayout({text, intro, followUp, hasCars: cars.length > 0});

  return (
    <div className="flex gap-2.5">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <p className="sr-only">Rizz:</p>
        {layout.order.map((section, index) => {
          const spacing = index === 0 ? '' : section === 'cars' ? 'mt-3' : 'mt-3.5';
          if (section === 'intro') {
            return (
              <p key="intro" className={`${TEXT_CLASS} whitespace-pre-wrap ${spacing}`}>
                <Spans spans={parseSpans(layout.intro)} />
              </p>
            );
          }
          if (section === 'body') {
            return <ReplyText key="body" text={layout.body} className={spacing} />;
          }
          return (
            // Same compact card as the Explore carousels; bleeds to the screen edge.
            <div
              key="cars"
              role="region"
              aria-label="Recommended cars"
              className={`carousel-touch no-scrollbar -mr-4 flex flex-nowrap gap-3 overflow-x-auto overscroll-x-contain scroll-smooth snap-x snap-proximity pb-1 pr-4 ${spacing}`}
            >
              {cars.map((car, carIndex) => (
                <CarCard
                  key={car.id}
                  car={car}
                  onBookTestDrive={onBookTestDrive}
                  className="animate-card-enter"
                  style={{animationDelay: `${cardEnterDelay(carIndex)}ms`}}
                />
              ))}
            </div>
          );
        })}

        {bookingAction ? (
          <ChatBookingPanel
            action={bookingAction}
            panelId={`booking-${messageId}`}
            onShowMessage={onShowMessage}
            onAsk={onAsk}
            onOutcome={onBookingOutcome}
          />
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
function ReplyText({text, className = ''}: {text: string; className?: string}) {
  return (
    <div className={`flex flex-col gap-2.5 ${TEXT_CLASS} ${className}`}>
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
