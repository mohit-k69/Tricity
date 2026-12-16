# RizzWelcome

A card-style welcome (empty-state) screen for the Rizz chat, brought over from
the `mohit-k69/Tricitycars` repo with its refactor (December 2026). It is
**not wired in**: the live chat screen still uses `ChatEmptyState`
(`src/components/chat/ChatEmptyState.tsx`).

It shows the agent name ("Hi, I'm Rizz"), one short line ("How can I help you
today?") and four option cards: **Start car discovery journey**, **Manage
appointments**, **Value my trade-in** and **Financing & offers**. UI only:
selecting an option calls `onSelect(id)`.

## Usage

To try it in place of `ChatEmptyState` in `RizzAiScreen.tsx`:

```tsx
import {RizzWelcome} from './RizzWelcome/RizzWelcome';

<RizzWelcome
  disabled={isReplying}
  onSelect={(id) => {
    if (id === 'car-discovery') onSendMessage('Help me find the right car');
    else onShowMessage('Coming soon.');
  }}
/>;
```

## Props

| Prop           | Default                       | Notes                                                                                                                                                   |
| -------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agentName`    | `"Rizz"`                      | Blank or whitespace-only names fall back to `"Rizz"`.                                                                                                   |
| `subtitle`     | `"How can I help you today?"` | Pass `""` to hide it.                                                                                                                                   |
| `options`      | `DEFAULT_RIZZ_OPTIONS`        | Any string ids are allowed; `onSelect` is typed to match. `hint` and `icon` are optional. An option with `disabled: true` is shown but can't be picked. |
| `onSelect`     | none                          | Called with the picked option's id.                                                                                                                     |
| `disabled`     | `false`                       | Disables every option, for example while a reply is loading.                                                                                            |
| `headingLevel` | `1`                           | Use `2` or lower if the page already has an `<h1>`.                                                                                                     |
| `className`    | none                          | Added to the root element.                                                                                                                              |

`DEFAULT_RIZZ_OPTIONS` is frozen. To change it, copy it first:

```tsx
const options = [
  ...DEFAULT_RIZZ_OPTIONS.filter((o) => o.id !== 'manage-appointments'),
  {id: 'test-drive', title: 'Book a test drive', hint: 'Pick a time'},
];
```

The name, heading-level and key logic lives in `src/utils/rizzWelcome.ts` and is
tested in `tests/rizzWelcome.test.ts`.
