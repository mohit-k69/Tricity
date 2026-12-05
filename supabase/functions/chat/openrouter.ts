/** Minimal OpenRouter client (OpenAI-compatible chat completions and embeddings). */

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1';
export const DEFAULT_CHAT_MODEL = 'openai/gpt-5.6-luna';
export const DEFAULT_EMBEDDING_MODEL = 'openai/text-embedding-3-small';
const REQUEST_TIMEOUT_MS = 25_000;
/** Caps the cost of a single completion (replies are short JSON). */
export const MAX_COMPLETION_TOKENS = 2000;

export interface ToolCall {
  id: string;
  type: 'function';
  function: {name: string; arguments: string};
}

export type LlmMessage =
  | {role: 'system' | 'user'; content: string}
  | {role: 'assistant'; content: string | null; tool_calls?: ToolCall[]}
  | {role: 'tool'; tool_call_id: string; content: string};

export type ToolChoice = 'auto' | 'required' | {type: 'function'; function: {name: string}};

export interface CompletionRequest {
  messages: LlmMessage[];
  tools?: readonly unknown[];
  /** Default 'auto'. 'required' or a named tool forces a tool call. */
  toolChoice?: ToolChoice;
  /** Lower than MAX_COMPLETION_TOKENS for small calls. */
  maxTokens?: number;
}

export interface CompletionResult {
  content: string | null;
  toolCalls: ToolCall[];
}

export type Complete = (request: CompletionRequest) => Promise<CompletionResult>;

export interface OpenRouterOptions {
  apiKey: string;
  chatModel?: string;
  embeddingModel?: string;
  /** Sent as HTTP-Referer / X-Title so OpenRouter can attribute usage. */
  appUrl?: string;
  appTitle?: string;
  fetchImpl?: typeof fetch;
}

export function createOpenRouter({
  apiKey,
  chatModel = DEFAULT_CHAT_MODEL,
  embeddingModel = DEFAULT_EMBEDDING_MODEL,
  appUrl,
  appTitle = 'Tricity AutoHub',
  fetchImpl = (...args) => fetch(...args),
}: OpenRouterOptions) {
  const post = async (path: string, body: unknown): Promise<Record<string, unknown>> => {
    const response = await fetchImpl(`${OPENROUTER_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': appTitle,
        ...(appUrl ? {'HTTP-Referer': appUrl} : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`OpenRouter ${path} returned ${response.status}`);
    }
    return (await response.json()) as Record<string, unknown>;
  };

  const complete: Complete = async ({messages, tools, toolChoice = 'auto', maxTokens}) => {
    const body = await post('/chat/completions', {
      model: chatModel,
      messages,
      max_tokens: Math.min(maxTokens ?? MAX_COMPLETION_TOKENS, MAX_COMPLETION_TOKENS),
      ...(tools?.length
        ? {tools, tool_choice: toolChoice, parallel_tool_calls: typeof toolChoice === 'string'}
        : {}),
      response_format: {type: 'json_object'},
    });
    const choice = (
      body.choices as {message?: {content?: unknown; tool_calls?: unknown}}[] | undefined
    )?.[0];
    const message = choice?.message ?? {};
    return {
      content: typeof message.content === 'string' ? message.content : null,
      toolCalls: Array.isArray(message.tool_calls) ? (message.tool_calls as ToolCall[]) : [],
    };
  };

  const embed = async (text: string): Promise<number[]> => {
    const body = await post('/embeddings', {model: embeddingModel, input: text});
    const vector = (body.data as {embedding?: unknown}[] | undefined)?.[0]?.embedding;
    if (!Array.isArray(vector) || !vector.every((value) => typeof value === 'number')) {
      throw new Error('OpenRouter returned no embedding');
    }
    return vector as number[];
  };

  return {complete, embed};
}
