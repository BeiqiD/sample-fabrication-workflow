import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import {
  ASSISTANT_LIMITS, PERSONAL_PROVIDERS, assistantKey, assistantModel, historyFull,
  type AssistantInput, type AssistantOptions, type AssistantReply, type PersonalProvider,
} from "../../shared/contracts/assistant";
import { askAssistant, assistantOptions } from "../lib/assistant-client";
import { AssistantDraft } from "../lib/assistant-draft";
import { captureApplicationOwner } from "../lib/authentication-client";
import { capturePageText, readablePage, type Excerpt } from "../lib/assistant-sources";
import { AssistantRecords } from "./AssistantRecords";
import "../assistant.css";

type Provider = PersonalProvider | "managed";
type Destination = { id: string; page: string; label: string };
type Turn = AssistantReply & { question: string; destination?: Destination };
interface PopupProps {
  open: boolean;
  dismiss: (clear: boolean, restoreFocus?: boolean) => void;
}

export default function AssistantPopup({ open, dismiss }: PopupProps) {
  const [owner] = useState(captureApplicationOwner);
  const target = useContext(AssistantDraft);
  const location = useLocation();
  const dialog = useRef<HTMLElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const latest = useRef<HTMLElement>(null);
  const pageNumber = useRef(0);
  const sending = useRef<AbortController | null>(null);
  const [options, setOptions] = useState<AssistantOptions | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [setupError, setSetupError] = useState("");
  const [provider, setProvider] = useState<Provider>("openai");
  const [model, setModel] = useState<string>(PERSONAL_PROVIDERS.openai.model);
  const [apiKey, setKey] = useState("");
  const [settings, setSettings] = useState(true);
  const [view, setView] = useState<"chat" | "records" | "review">("chat");
  const [attached, setAttached] = useState<Excerpt[]>([]);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const connection = provider === "managed" ? options?.managed : PERSONAL_PROVIDERS[provider];
  const locked = pending || turns.length > 0;
  const chars = attached.reduce((n, item) => n + item.text.length, 0);
  const sizeOK = chars <= ASSISTANT_LIMITS.context && attached.every(item => item.text.trim());
  const ready = Boolean(connection && (provider === "managed" || (assistantKey(apiKey.trim()) && assistantModel(model.trim()))));
  const full = historyFull(turns);
  const canSend = ready && !pending && !full && !!question.trim() && question.length <= ASSISTANT_LIMITS.question && sizeOK;
  const hasProvider = options && (options.personal || options.managed);

  useEffect(() => {
    const controller = new AbortController();
    setSetupError("");
    void assistantOptions(owner, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setOptions(result);
      if (result.managed) { setProvider("managed"); setSettings(false); }
    }).catch(error => { if (!controller.signal.aborted) setSetupError(error.message); });
    return () => controller.abort();
  }, [attempt, owner]);
  useEffect(() => () => { sending.current?.abort(); }, []);
  useEffect(() => {
    if (open) dialog.current?.focus({ preventScroll: true });
  }, [open, view]);
  useEffect(() => {
    if (open && view === "chat" && turns.length) latest.current?.scrollIntoView?.({ block: "start" });
  }, [turns, view, open]);

  function changeProvider(value: Provider) {
    setProvider(value); setKey(""); setError("");
    if (value !== "managed") setModel(PERSONAL_PROVIDERS[value].model);
  }
  function readPage() {
    const main = document.getElementById("main-content");
    const page = main && capturePageText(main, location.pathname);
    if (!page) { setError("No readable page text here. You can still type a question."); return; }
    const n = ++pageNumber.current;
    setAttached(previous => [...previous, { key: "page-" + n, label: "Page text " + n + (page.clipped ? " · first 12,000 characters" : ""), text: page.text }]);
    setError(""); setView("review");
  }
  function newChat() {
    if (sending.current) return;
    setQuestion(""); setTurns([]); setError(""); setCopied(null); setAttached([]); setView("chat");
    composer.current?.focus();
  }
  function stop() {
    const controller = sending.current;
    sending.current = null;
    controller?.abort(); setPending(false);
    setError("Stopped waiting. The service may still process and charge for this request.");
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend || sending.current || !owner.isCurrent()) return;
    const draft = target?.current;
    const destination = draft ? { id: draft.id, label: draft.label, page: location.key } : undefined;
    const input: AssistantInput = {
      connection: provider === "managed" ? { provider, ...options!.managed! }
        : { provider, apiKey: apiKey.trim(), model: model.trim() },
      question: question.trim(), records: attached.map(item => item.text),
      history: turns.map(({ question, answer }) => ({ question, answer })),
    };
    const request = new AbortController();
    sending.current = request;
    setPending(true); setSettings(false); setError(""); setCopied(null);
    try {
      const result = await askAssistant(owner, request.signal, input);
      if (request.signal.aborted || !owner.isCurrent()) return;
      setTurns(previous => [...previous, { question: input.question, ...result, destination }]);
      setQuestion("");
    } catch (reason) {
      if (!request.signal.aborted && owner.isCurrent()) {
        setError((reason as Error).message);
        if (provider !== "managed" && !turns.length) setSettings(true);
      }
    } finally {
      if (sending.current === request) { sending.current = null; setPending(false); }
    }
  }
  async function copy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index); setError("");
    } catch { setError("Select the answer and copy it with your device controls."); }
  }
  function insert(destination: Destination, answer: string) {
    const current = target?.current;
    if (!owner.isCurrent() || destination.page !== location.key || current?.id !== destination.id || !current.insert(answer)) {
      setError("The destination changed or has a draft. Nothing was replaced. You can copy the answer instead.");
      return;
    }
    setError(""); dismiss(false, false);
  }
  if (!open) return null;
  return <section id="assistant-dialog" className="assistant-popup" role="dialog" aria-labelledby="assistant-title"
    onPaste={event => event.stopPropagation()}
    tabIndex={-1} ref={dialog} onKeyDown={event => {
      // Keep application shortcuts (especially Project save) out of the dialog.
      event.stopPropagation();
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") event.preventDefault();
      if (event.key === "Escape" && !event.nativeEvent.isComposing) dismiss(false);
    }}>
    <div className="assistant-header">
      <h2 id="assistant-title">AI assistant</h2>
      <button type="button" className="text-button" disabled={pending} onClick={newChat}
        title="Clear the conversation and attached text. Keep the connection.">New chat</button>
      <button type="button" className="assistant-icon" aria-label="Minimize assistant" title="Minimize" onClick={() => dismiss(false)}>−</button>
      <button type="button" className="assistant-icon" aria-label="Close and clear assistant" title="Close and clear chat and key" onClick={() => dismiss(true)}>×</button>
    </div>
    <div className="assistant-scroll" key={view}>
      {setupError ? <div role="alert">{setupError} <button className="text-button" type="button" onClick={() => setAttempt(v => v + 1)}>Retry</button></div>
        : !options ? <p role="status">Checking connection options…</p>
        : !hasProvider ? <p>AI is unavailable for this account. An administrator can enable personal API keys or a shared connection.</p>
        : view === "records" ? <AssistantRecords attached={attached} onBack={() => setView("chat")}
          onAdd={items => { setAttached(previous => [...previous, ...items]); setView("review"); }} />
        : view === "review" ? <div className="assistant-review">
          <button type="button" className="text-button" onClick={() => setView("chat")}>← Back to chat</button>
          <h3>{locked ? "Text in this conversation" : "Review before sending"}</h3>
          <p>{locked ? "Start a new chat to change the context." : "Edit or remove sensitive text. The assistant sends only the text below and this conversation."}</p>
          {attached.map((item, i) => <div key={item.key}>
            <label>[{i + 1}] {item.label}
              <textarea spellCheck={false} rows={attached.length === 1 ? 10 : 4} value={item.text} readOnly={locked}
                onChange={e => setAttached(attached.map(entry => entry === item ? { ...entry, text: e.target.value } : entry))} />
            </label>
            {!locked && <button type="button" className="text-button" onClick={() => setAttached(attached.filter(entry => entry !== item))}>Remove [{i + 1}]</button>}
          </div>)}
          <p>{chars.toLocaleString()} / {ASSISTANT_LIMITS.context.toLocaleString()} characters</p>
          {!sizeOK && <p role="alert">Shorten the selection and remove empty excerpts.</p>}
          <button type="button" className="button" onClick={() => setView("chat")}>{locked || !attached.length ? "Back to chat" : "Use reviewed text"}</button>
        </div> : <>
          <div className="assistant-connection">
            <button type="button" className="assistant-provider" aria-expanded={settings} onClick={() => setSettings(!settings)}>
              <span>{provider === "managed" ? "Shared" : PERSONAL_PROVIDERS[provider].name} · {provider === "managed" ? connection?.model : model || "Choose a model"}</span>
              <span aria-hidden="true">⌄</span>
            </button>
            {settings && <div className="assistant-config">
              <label>Connection
                <select value={provider} disabled={locked} onChange={e => changeProvider(e.target.value as Provider)}>
                  {options.managed && <option value="managed">Shared connection</option>}
                  {options.personal && Object.entries(PERSONAL_PROVIDERS).map(([id, p]) => <option key={id} value={id}>{p.name} · personal key</option>)}
                </select>
              </label>
              {provider === "managed" ? <p>The administrator provides this connection. No personal key is needed.</p> : <>
                <label>Model ID<input value={model} disabled={locked} maxLength={128} spellCheck={false} autoComplete="off"
                  placeholder="Enter a model from your API account" onChange={e => setModel(e.target.value)} /></label>
                <label>Temporary API key<input type="password" value={apiKey} disabled={pending} maxLength={512} autoComplete="off"
                  spellCheck={false} placeholder="Paste a provider API key" onChange={e => setKey(e.target.value)} /></label>
                <p>Kept in memory until you close or reload. Sent through this server to {connection?.host} only with your messages.</p>
                {apiKey && <button className="text-button" type="button" disabled={pending} onClick={() => setKey("")}>Forget key</button>}
                {apiKey && !ready && <p role="alert">Check the model ID and API key format.</p>}
              </>}
              {locked && <p>Start a new chat to change the service or model.</p>}
            </div>}
          </div>
          {!turns.length && !settings && !pending && <div className="assistant-intro">
            <h3>What would you like to work on?</h3>
            <p>Ask directly, read this page or select individual records. Check AI answers against your original observations.</p>
          </div>}
          {turns.map((turn, i) => <article className="assistant-turn" key={i} ref={i === turns.length - 1 ? latest : undefined}>
            <p className="assistant-question assistant-text">{turn.question}</p>
            <p className="assistant-text">{turn.answer}</p>
            {turn.limited && <p>Reply shortened. Ask for a shorter answer before relying on it.</p>}
            <div className="assistant-row">
              <button type="button" className="text-button" onClick={() => void copy(turn.answer, i)}>{copied === i ? "Copied" : "Copy"}</button>
              {turn.destination && !turn.limited && turn.destination.page === location.key && !pending
                && turn.answer.length <= 10_000 && !/!\[|<img\b/i.test(turn.answer) &&
                <button type="button" className="text-button" onClick={() => insert(turn.destination!, turn.answer)}>
                  Use as draft · {turn.destination.label}
                </button>}
            </div>
          </article>)}
          {pending && <p className="assistant-pending" role="status">Waiting for a reply…</p>}
        </>}
    </div>
    {hasProvider && view === "chat" && <form className="assistant-compose" onSubmit={send}>
      <div className="assistant-row">
        {!locked && <>
          {readablePage(location.pathname) && <button className="button compact-button" type="button"
            disabled={attached.length >= ASSISTANT_LIMITS.records} onClick={readPage}>Read this page</button>}
          <button type="button" className="button compact-button" onClick={() => { setView("records"); setError(""); }}>Select records</button>
        </>}
        {attached.length > 0 && <button className="text-button" type="button" onClick={() => setView("review")}>Review text ({attached.length})</button>}
        {attached.length > 0 && !question && !pending && !full && <button className="text-button" type="button" onClick={() => {
          setQuestion(navigator.language.startsWith("zh") ? "总结所选内容，列出主要观察结果和未解决的问题，并注明来源编号。" : "Summarize the selected text. Cite the excerpt numbers and list observations and open questions.");
          composer.current?.focus();
        }}>Summarize</button>}
      </div>
      {!sizeOK && <p role="alert">Review the selected text before sending.</p>}
      {!ready && !settings && <button type="button" className="text-button" onClick={() => {
        setSettings(true);
        dialog.current?.querySelector(".assistant-provider")?.scrollIntoView?.({ block: "start" });
      }}>Set up your model and API key</button>}
      {error && <p role="alert">{error}</p>}
      {full ? <p role="status">This conversation has reached its limit. Start a new chat to continue.</p> : <>
        <textarea ref={composer} rows={3} aria-label="Message the assistant" value={question} readOnly={pending}
          placeholder="Ask a question…" onChange={e => setQuestion(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing && e.keyCode !== 229 && !e.repeat) {
              e.preventDefault(); e.currentTarget.form?.requestSubmit();
            }
          }} />
        {question.length > ASSISTANT_LIMITS.question && <p role="alert">Shorten your question to {ASSISTANT_LIMITS.question} characters.</p>}
        <div className="assistant-send">
          <p>{attached.length ? "Text and chat" : "Chat only"} to <strong>{connection?.host}</strong>. API charges may apply.</p>
          {pending ? <button type="button" className="button" onClick={stop}>Stop</button>
            : <button className="button primary" disabled={!canSend} aria-keyshortcuts="Control+Enter Meta+Enter">Send</button>}
        </div>
      </>}
      <span role="status" className="visually-hidden">{!pending && turns.length ? "Reply received." : ""}</span>
    </form>}
  </section>;
}
