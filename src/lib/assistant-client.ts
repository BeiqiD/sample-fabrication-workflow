import { isAssistantInput, isAssistantOptions, isAssistantReply, type AssistantInput } from "../../shared/contracts/assistant";
import type { ApplicationOwner } from "./authentication-client";

const messages = {
  input: "Check your question, model ID, key and selected text.",
  connection: "The connection or your access changed. Close the assistant and check again.",
  credentials: "The service rejected its API key. Check the key and model access.",
  model: "The service rejected this request. Check the model ID and try a shorter message.",
  busy: "A reply is already in progress. Please wait for it to finish.",
  quota: "The service reached a rate or spending limit. Check your API account or try later.",
  empty: "The service returned no usable text. Check your model and try again.",
  timeout: "The request timed out. The service may still charge for it.",
  provider: "The service did not return a usable reply. Your question is still here.",
  access: "Check your sign-in before using the assistant.",
};

async function exchange(owner: ApplicationOwner, signal: AbortSignal, input?: AssistantInput) {
  let response: Response;
  try {
    response = await owner.fetch("/api/assistant", {
      method: input ? "POST" : "GET", cache: "no-store", credentials: "same-origin", redirect: "error", signal,
      ...(input ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) } : {}),
    });
  } catch {
    throw new Error("Could not reach the assistant. Check your connection.");
  }
  const result: unknown = await response.json().catch(() => null);
  owner.assertCurrent();
  if (!response.ok) {
    const code = (result as { error?: unknown } | null)?.error;
    throw new Error(typeof code === "string" && Object.hasOwn(messages, code)
      ? messages[code as keyof typeof messages] : response.status === 403 ? messages.access : messages.provider);
  }
  return result;
}

export async function assistantOptions(owner: ApplicationOwner, signal: AbortSignal) {
  const result = await exchange(owner, signal);
  if (!isAssistantOptions(result)) throw new Error("Could not check assistant connections.");
  return result;
}

export async function askAssistant(owner: ApplicationOwner, signal: AbortSignal, input: AssistantInput) {
  if (!isAssistantInput(input)) throw new Error(messages.input);
  const result = await exchange(owner, signal, input);
  if (!isAssistantReply(result)) throw new Error(messages.provider);
  return result;
}
