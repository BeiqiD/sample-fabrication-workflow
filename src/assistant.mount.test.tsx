import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { Link, MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantHost } from "./components/AssistantHost";
import { DraftDestination } from "./lib/assistant-draft";
import { capturePageText } from "./lib/assistant-sources";
import type { AssistantInput } from "../shared/contracts/assistant";

const shared = { personal: true, managed: { host: "research.example.org", model: "shared-model" } };
const personal = { personal: true, managed: null };
const key = "temporary-key-for-tests";
const requests = vi.fn<typeof fetch>();
function json(value: unknown, status = 200) { return Response.json(value, { status }); }
function renderHost(entry = "/samples", content: ReactNode = null) {
  const anchor = document.createElement("span");
  document.body.appendChild(anchor);
  render(<MemoryRouter initialEntries={[entry]}>
    <AssistantHost anchor={anchor}>
      <main id="main-content"><h1>Selected study</h1>
        <div hidden>Private</div>
        <form><p>In progress</p><input value="input-private" readOnly /></form>
        <Link to="/projects">Next page</Link>
        {content}
      </main>
    </AssistantHost>
  </MemoryRouter>);
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const field = (name: string | RegExp) => screen.getByLabelText(name) as HTMLInputElement;
const change = (name: string | RegExp, value: string) => fireEvent.change(field(name), { target: { value } });
const message = "Message the assistant";
const inputFor = (index: number) => JSON.parse(String(requests.mock.calls[index][1]?.body)) as AssistantInput;
async function open() {
  click("AI assistant");
  await screen.findByLabelText(message);
}
// Transform the lazy chunk once, outside of DOM query timeouts on cold builds.
beforeAll(async () => { await import("./components/AssistantPopup"); });
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  requests.mockReset();
  vi.stubGlobal("fetch", requests);
});
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Assistant text capture", () => {
  it("omits forms, hidden regions, private editors, control values, URLs and collapsed content", () => {
    const main = document.createElement("main");
    main.innerHTML = '<p>Visible</p><a href="/private-url">Link</a><div hidden>hidden</div>'
      + '<input value="key"><textarea>draft</textarea><select><option>setting</option></select>'
      + '<form>pending</form><span aria-hidden="true">icon</span><div inert>inert</div>'
      + '<button>action</button><div contenteditable>draft</div><div role="dialog">modal</div>'
      + '<div class="project-rich-editor-preview">preview</div><div data-assistant-private>secret</div>'
      + '<div class="comment-card-copy"><small>author@example.test</small></div>'
      + '<div class="sample-note-author">sample@example.test</div><div class="event-meta"><span>actor@example.test</span></div>'
      + '<div class="comment-attachment-list">filename</div><div class="sample-note-attachments">file</div>'
      + '<div class="sample-note-content"><strong class="comment-upload-state">failed</strong>unfinished</div>'
      + '<div style="display:none"><p>concealed</p></div><p style="visibility:hidden">private</p>'
      + '<details><summary>Title</summary>folded<p>hidden</p></details><img alt="file" src="/asset">'
      + '<div class="visually-hidden">hidden</div><p>已记录</p>';
    document.body.appendChild(main);
    expect(capturePageText(main, "/samples/study")).toEqual({ text: "Visible\nLink\nTitle\n已记录", clipped: false });
    for (const path of ["/settings", "/settings/data", "/samples/new", "/samples/new/", "/login", "/processing-admin"]) {
      expect(capturePageText(main, path)).toBeNull();
    }
    main.textContent = "字".repeat(12_001);
    expect(capturePageText(main, "/processing")).toEqual({ text: "字".repeat(12_000), clipped: true });
    main.textContent = "字".repeat(11_999) + "🔬";
    expect(capturePageText(main, "/processing")).toEqual({ text: "字".repeat(11_999), clipped: true });
    main.textContent = "";
    expect(capturePageText(main, "/processing")).toBeNull();
  });
});

describe("Optional assistant popup", () => {
  it("keeps the key in memory through minimize, sends edited text only after confirmation and clears on close", async () => {
    requests.mockResolvedValueOnce(json(personal))
      .mockResolvedValueOnce(json({ answer: "Observation [1]", limited: false }))
      .mockResolvedValueOnce(json({ answer: "Next answer", limited: false }))
      .mockResolvedValueOnce(json(personal));
    renderHost();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(requests).not.toHaveBeenCalled();
    await open();
    expect(requests).toHaveBeenCalledWith("/api/assistant", expect.objectContaining({ method: "GET", cache: "no-store" }));
    expect(field("Temporary API key").type).toBe("password");
    change("Temporary API key", key);
    change(message, "请帮我核对记录");
    fireEvent.keyDown(field(message), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button("AI assistant"));
    await open();
    expect(field("Temporary API key").value).toBe(key);
    click("Read this page");
    expect(field(/Page text 1/).value).toBe("Selected study\nNext page");
    change(/Page text 1/, "Reviewed observation");
    click("Use reviewed text");
    expect(requests).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(field(message), { key: "Enter", ctrlKey: true, isComposing: true });
    expect(requests).toHaveBeenCalledTimes(1);
    click("Send");
    await screen.findByText("Observation [1]");
    const input = inputFor(1);
    expect(input).toEqual({ connection: { provider: "openai", model: "gpt-4.1-mini", apiKey: key },
      records: ["Reviewed observation"], history: [], question: "请帮我核对记录" });
    expect(screen.queryByText("Read this page")).toBeNull();
    click(/Review text/);
    expect(field(/Page text 1/).readOnly).toBe(true);
    click("Back to chat");
    change(message, "What is missing?");
    fireEvent.keyDown(field(message), { key: "Enter", metaKey: true });
    await screen.findByText("Next answer");
    expect(inputFor(2).history).toEqual([{ question: input.question, answer: "Observation [1]" }]);
    expect(inputFor(2).records).toEqual(input.records);
    expect(JSON.stringify([localStorage, sessionStorage])).not.toContain(key);
    click("Close and clear assistant");
    await open();
    expect(field("Temporary API key").value).toBe("");
    expect(screen.queryByText("Next answer")).toBeNull();
    expect(screen.queryByText(/Review text/)).toBeNull();
  });

  it("allows direct conversation without scraping the current page and renders inert text", async () => {
    const answer = '<img src="https://example.test/pixel"> ![file](url)';
    requests.mockResolvedValueOnce(json(shared)).mockResolvedValueOnce(json({ answer, limited: false }));
    const insert = vi.fn(() => true);
    renderHost("/settings/storage", <DraftDestination id="target" label="Note" insert={insert} />);
    await open();
    expect(screen.queryByText("Read this page")).toBeNull();
    expect(screen.queryByLabelText("Temporary API key")).toBeNull();
    change(message, "Hello");
    click("Send");
    await screen.findByText(answer);
    expect(inputFor(1)).toEqual({ connection: { provider: "managed", ...shared.managed },
      records: [], question: "Hello", history: [] });
    expect(screen.getByRole("dialog").querySelector("img")).toBeNull();
    expect(screen.queryByText(/Use as draft/)).toBeNull();
    expect(insert).not.toHaveBeenCalled();
    click("New chat");
    expect(screen.queryByText(answer)).toBeNull();
  });

  it("clears the key on provider change and never sends rejected or removed context", async () => {
    requests.mockResolvedValueOnce(json(personal))
      .mockResolvedValueOnce(json({ error: "quota", other: key }, 429));
    renderHost();
    await open();
    change("Temporary API key", key);
    change(/Connection/, "deepseek");
    expect(field("Temporary API key").value).toBe("");
    change("Model ID", "model-from-account");
    change("Temporary API key", key);
    click("Read this page");
    change(/Page text/, "x".repeat(24_001));
    click("Use reviewed text");
    change(message, "No excerpts");
    expect((button("Send") as HTMLButtonElement).disabled).toBe(true);
    click(/Review text/);
    click("Remove [1]");
    click("Back to chat");
    click("Send");
    await screen.findByText(/rate or spending limit/);
    expect(screen.getByRole("alert").textContent).not.toContain(key);
    expect(inputFor(1).records).toEqual([]);
    expect(inputFor(1).connection).toEqual({ provider: "deepseek", model: "model-from-account", apiKey: key });
    expect(field(message).value).toBe("No excerpts");
    click("Forget key");
    expect(field("Temporary API key").value).toBe("");
  });

  it("cancels in-flight requests, ignores late replies and keeps the unsent text for an explicit retry", async () => {
    let respond!: (response: Response) => void;
    requests.mockResolvedValueOnce(json(shared))
      .mockImplementationOnce(() => new Promise(r => { respond = r; }))
      .mockResolvedValueOnce(json({ answer: "Retry result", limited: false }));
    renderHost();
    await open();
    change(message, "Retry safely");
    click("Send");
    click("Stop");
    expect(requests.mock.calls[1][1]?.signal?.aborted).toBe(true);
    expect(field(message).value).toBe("Retry safely");
    click("Send");
    await screen.findByText("Retry result");
    await act(async () => respond(json({ answer: "Stale", limited: false })));
    expect(screen.queryByText("Stale")).toBeNull();
    expect(requests).toHaveBeenCalledTimes(3);
  });

  it("keeps the document usable on a setup error and offers no disabled provider", async () => {
    requests.mockRejectedValueOnce(new Error("private data")).mockResolvedValueOnce(json({ personal: false, managed: null }));
    renderHost();
    click("AI assistant");
    await screen.findByText(/Could not reach/);
    expect(screen.queryByText(/private data/)).toBeNull();
    click("Retry");
    await screen.findByText(/unavailable for this account/);
    expect(screen.queryByText("Send")).toBeNull();
    click("Close and clear assistant");
    expect(screen.getByText("Selected study")).toBeTruthy();
  });

  it("changes only the frozen destination on explicit request, with no automatic submission", async () => {
    const insert = vi.fn(() => true);
    function Editor() {
      const [revision, update] = useState("v1");
      return <><button onClick={() => update("v2")}>Edit elsewhere</button>
        <DraftDestination id={revision} label="One step" insert={insert} /></>;
    }
    requests.mockResolvedValueOnce(json(shared))
      .mockResolvedValueOnce(json({ answer: "First draft", limited: false }))
      .mockResolvedValueOnce(json({ answer: "Second draft", limited: false }));
    renderHost("/processing/123", <Editor />);
    await open();
    change(message, "Write a draft");
    click("Send");
    await screen.findByText("First draft");
    click("Edit elsewhere");
    click(/Use as draft/);
    expect(screen.getByRole("alert").textContent).toMatch(/Nothing was replaced/);
    expect(insert).not.toHaveBeenCalled();
    change(message, "Try again");
    click("Send");
    await screen.findByText("Second draft");
    expect(insert).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByText("Second draft").closest("article")!).getByRole("button", { name: /Use as draft/ }));
    expect(insert).toHaveBeenCalledExactlyOnceWith("Second draft");
    expect(screen.queryByRole("dialog")).toBeNull();
    await open();
    fireEvent.click(screen.getByRole("link"));
    await waitFor(() => expect(screen.queryByText(/Use as draft/)).toBeNull());
    expect(requests).toHaveBeenCalledTimes(3);
  });

  it("combines only selected project captions and ready sample notes, keeping files and identity out", async () => {
    const createdAt = "2026-12-16T10:00:00Z";
    const comment = { createdAt, actorEmail: "private@example.org", images: [], attachments: [{ filename: "private.file" }] };
    requests.mockResolvedValueOnce(json(shared))
      .mockResolvedValueOnce(json({
        project: { id: "p1", title: "Study" },
        items: [{ id: "i", createdSequence: 1, itemType: "content", projectContentId: "content" }],
        placements: [{ id: "place", projectItemId: "i" }],
        contents: [{ id: "content", contentType: "attachment", attachmentCaption: "Blue area", attachmentSourceUrl: "https://private.me" }],
        attachments: [{ projectContentId: "content", originalName: "private.file", fileUrl: "/files/private", byteSize: 80 }],
        references: [],
      }))
      .mockResolvedValueOnce(json({
        project: { id: "p1", title: "Study" }, items: [], placements: [], contents: [], attachments: [], references: [],
      }))
      .mockResolvedValueOnce(json({ projects: [] }))
      .mockResolvedValueOnce(json({ samples: [{ id: "s1", title: "Film", code: "A-1" }], pagination: { totalPages: 1 } }))
      .mockResolvedValueOnce(json({
        id: "s1", code: "A-1", description: "Unselected", events: [],
        comments: [{ ...comment, id: "a", status: "ready", body: "光学观察" },
          { ...comment, id: "b", status: "ready", body: " " }, { ...comment, id: "c", status: "pending", body: "Pending" }],
        runs: [{ id: "r1", sequenceNo: 1, templateName: "Run", templateVersion: 1, steps: [
          { id: "t1", status: "pending", title: "Inspection", planStatus: "current", comments: [
            { ...comment, id: "d", status: "failed", body: "Failed" },
            { ...comment, id: "e", status: "ready", body: "", assetKey: "private-file" },
          ] },
        ] }],
      }))
      .mockResolvedValueOnce(json({ answer: "Notes [1] [2]", limited: false }));
    renderHost("/projects/p1");
    await open();
    click("Select records");
    fireEvent.click(await screen.findByLabelText(/Study · Caption/));
    click("Attach selected (1)");
    click("Use reviewed text");
    click("Select records");
    await screen.findByText("No saved text available for this record.");
    click("Change source");
    await screen.findByText("No matching records.");
    click("Samples");
    fireEvent.click(await screen.findByText("A-1 · Film"));
    fireEvent.click(await screen.findByLabelText(/A-1 · Sample note/));
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    click("Select all");
    expect(button("Attach selected (3)")).toBeTruthy();
    click("Clear selection");
    expect((button("Attach selected (0)") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/A-1 · Sample note/));
    click("Attach selected (1)");
    click("Use reviewed text");
    click("Summarize");
    expect(field(message).value.length).toBeGreaterThan(10);
    expect(requests.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    click("Send");
    await screen.findByText("Notes [1] [2]");
    expect(inputFor(6).records).toEqual(["Study · Caption 1\nBlue area", "A-1 · Sample note · 2026-12-16\nAdded directly to this sample\n光学观察"]);
  });

  it("can review the end of a long project note without silently sending the beginning", async () => {
    const markdownSource = "Private start\n" + "🔬".repeat(13_000) + "\nLast observation";
    requests.mockResolvedValueOnce(json(shared)).mockResolvedValueOnce(json({
      project: { id: "p1", title: "Study" },
      items: [{ id: "i", createdSequence: 1, itemType: "content", projectContentId: "content" }],
      placements: [{ id: "place", projectItemId: "i" }],
      contents: [{ id: "content", contentType: "markdown", markdownSource }], attachments: [], references: [],
    })).mockResolvedValueOnce(json({ answer: "End of note", limited: false }));
    renderHost("/projects/p1");
    await open();
    click("Select records");
    const parts = await screen.findAllByRole("checkbox");
    expect(parts).toHaveLength(3);
    expect(screen.queryByText("Select all")).toBeNull();
    const preview = Array.from(document.querySelectorAll(".assistant-pick-list details p"), node => node.textContent!.split("\n").slice(1).join("\n"));
    expect(preview.join("")).toBe(markdownSource);
    expect(preview.every(text => !/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/.test(text))).toBe(true);
    for (const part of parts) fireEvent.click(part);
    expect((button("Attach selected (3)") as HTMLButtonElement).disabled).toBe(true);
    click("Clear selection");
    fireEvent.click(parts[2]);
    click("Attach selected (1)");
    expect(field(/part 3 of 3/).value).toContain("Last observation");
    click("Use reviewed text");
    change(message, "What is in this excerpt?");
    click("Send");
    await screen.findByText("End of note");
    expect(inputFor(2).records).toHaveLength(1);
    expect(inputFor(2).records[0]).not.toContain("Private start");
    expect(inputFor(2).records[0]).toContain("Last observation");
  });
});
