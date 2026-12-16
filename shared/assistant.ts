// Transport only accepts reviewed text. There is no file, URL, tool or write
// capability in an assistant request.
export const ASSISTANT_LIMITS = {
  records: 24, context: 24_000, question: 4_000, answer: 12_000,
  turns: 8, history: 32_000, requestBytes: 256 * 1024, responseBytes: 192 * 1024,
} as const;

export const PERSONAL_PROVIDERS = {
  openai: { name: "OpenAI", host: "api.openai.com", model: "gpt-4.1-mini" },
  deepseek: { name: "DeepSeek", host: "api.deepseek.com", model: "" },
} as const;
export type PersonalProvider = keyof typeof PERSONAL_PROVIDERS;
export type ManagedAssistant = { host: string; model: string };
export type AssistantOptions = { personal: boolean; managed: ManagedAssistant | null };
export type AssistantConnection =
  | ({ provider: "managed" } & ManagedAssistant)
  | { provider: PersonalProvider; model: string; apiKey: string };

export type AssistantTurn = { question: string; answer: string };
export interface AssistantInput {
  connection: AssistantConnection;
  question: string;
  records: string[];
  history: AssistantTurn[];
}
export type AssistantReply = { answer: string; limited: boolean };

function shape(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && value.trim() !== "" && !value.includes("\0");
}
export function assistantModel(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127}$/.test(value);
}
export function assistantKey(value: unknown): value is string {
  return typeof value === "string" && /^[\x21-\x7e]{8,512}$/.test(value);
}
function host(value: unknown): value is string {
  return typeof value === "string" && value.length <= 253 && /^[a-z0-9.-]+\.[a-z]{2,63}$/.test(value);
}
export function isAssistantOptions(value: unknown): value is AssistantOptions {
  return shape(value, ["personal", "managed"]) && typeof value.personal === "boolean"
    && (value.managed === null || (shape(value.managed, ["host", "model"])
      && host(value.managed.host) && assistantModel(value.managed.model)));
}
export function isAssistantReply(value: unknown): value is AssistantReply {
  return shape(value, ["answer", "limited"]) && text(value.answer, ASSISTANT_LIMITS.answer) && typeof value.limited === "boolean";
}
function connection(value: unknown): value is AssistantConnection {
  return (shape(value, ["provider", "model", "host"]) && value.provider === "managed" && host(value.host) && assistantModel(value.model))
    || (shape(value, ["provider", "model", "apiKey"]) && (value.provider === "openai" || value.provider === "deepseek")
      && assistantModel(value.model) && assistantKey(value.apiKey));
}
export function historyFull(history: AssistantTurn[]) {
  return history.length >= ASSISTANT_LIMITS.turns
    || history.reduce((n, turn) => n + turn.question.length + turn.answer.length, 0) > ASSISTANT_LIMITS.history;
}
export function isAssistantInput(value: unknown): value is AssistantInput {
  const limits = ASSISTANT_LIMITS;
  return shape(value, ["connection", "question", "records", "history"]) && connection(value.connection)
    && text(value.question, limits.question)
    && Array.isArray(value.records) && value.records.length <= limits.records
    && value.records.every(record => text(record, limits.context))
    && value.records.reduce((n, record) => n + record.length, 0) <= limits.context
    && Array.isArray(value.history) && value.history.length < limits.turns
    && value.history.every(turn => shape(turn, ["question", "answer"])
      && text(turn.question, limits.question) && text(turn.answer, limits.answer))
    && !historyFull(value.history);
}
