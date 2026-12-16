import type { ProjectSnapshot } from "../../shared/project-api";
import { ASSISTANT_LIMITS } from "../../shared/contracts/assistant";
import type { SampleDetail } from "../../shared/types";
import { projectReadingNodes } from "./project-map-model";
import { collectSampleNotes } from "./sampleNotes";

export interface Excerpt {
  key: string;
  label: string;
  text: string;
}

// A project note can contain 200,000 characters. Keep the entire source
// available for selection, including its end, without increasing the send cap.
function recordParts(key: string, label: string, content: string): Excerpt[] {
  const text = label + "\n" + content;
  if (text.length <= ASSISTANT_LIMITS.context) return [{ key, label, text }];
  const title = label.length <= 512 ? label : "Long record";
  const source = label.length <= 512 ? content : text;
  const size = Math.floor(ASSISTANT_LIMITS.context / 2) - title.length - 32;
  const parts: string[] = [];
  for (let start = 0; start < source.length;) {
    let end = Math.min(source.length, start + size);
    if (end < source.length) {
      const line = source.lastIndexOf("\n", end - 1);
      if (line > start + size / 2) end = line + 1;
      else if (/[\uD800-\uDBFF]/.test(source[end - 1])) end--;
    }
    parts.push(source.slice(start, end));
    start = end;
  }
  return parts.map((part, index) => {
    const heading = title + " · part " + (index + 1) + " of " + parts.length;
    return { key: key + ":" + index, label: heading, text: heading + "\n" + part };
  });
}

export function projectExcerpts(snapshot: ProjectSnapshot): Excerpt[] {
  if (snapshot.project.deletedAt) return [];
  return projectReadingNodes(snapshot).flatMap(node => {
    const content = (node.kind === "markdown" ? node.markdownSource
      : node.kind === "attachment" ? node.attachmentCaption : node.excerpt)?.trim();
    if (!content) return [];
    const type = node.kind === "markdown" ? "Note" : node.kind === "attachment" ? "Caption" : "Reference excerpt";
    const label = snapshot.project.title + " · " + type + " " + node.createdSequence;
    return recordParts(JSON.stringify(["project", snapshot.project.id, node.itemId]), label, content);
  });
}

export function sampleExcerpts(sample: SampleDetail): Excerpt[] {
  const entries: Excerpt[] = [];
  function add(id: string, title: string, content: string) {
    const label = sample.code + " · " + title;
    entries.push(...recordParts(JSON.stringify(["sample", sample.id, id]), label, content));
  }
  if (sample.description?.trim()) add("description", "Description", sample.description.trim());
  // The notes timeline also contains placeholders for files and empty entries.
  // Include only authored text, never a synthesized file label.
  const bodies = new Set((sample.comments ?? []).filter(comment => comment.body.trim()).map(comment => "submission:" + comment.id));
  for (const run of sample.runs) for (const step of run.steps) {
    for (const comment of step.comments) if (comment.body.trim()) bodies.add("comment:" + comment.id);
  }
  for (const note of collectSampleNotes(sample)) {
    if (note.status !== "ready" || note.kind === "execution_image" || !note.body.trim()) continue;
    if ((note.kind === "process_comment" || note.submissionId) && !bodies.has(note.id)) continue;
    if (note.sampleEvent && !note.sampleEvent.body?.trim()) continue;
    add(note.id, note.label + " · " + note.createdAt.slice(0, 10), [note.context, note.body].filter(Boolean).join("\n"));
  }
  for (const run of sample.runs) {
    for (const step of run.steps) {
      if (step.planStatus !== "current") continue;
      const label = [run.runKind === "metrology" ? "Metrology" : "Run", run.sequenceNo, "·", run.templateName, "·", step.title].join(" ");
      const lines = [step.status.replace("_", " "), step.toolName, step.parametersText, step.notes].filter(Boolean);
      add("step:" + step.id, label, lines.join("\n"));
    }
  }
  return entries;
}

export function readablePage(pathname: string) {
  return /^\/(?:processing|samples|projects|templates|references|search)(?:\/|$)/.test(pathname)
    && !/^\/samples\/new\/*$/i.test(pathname);
}

// Read only rendered text nodes on an eligible work surface. No outerHTML,
// link targets, field values, hidden controls or selectors from a model.
const exclude = [
  "input", "textarea", "select", "button", "form", "script", "style", "noscript", "svg", "template",
  "[contenteditable]", "[hidden]", "[inert]", '[aria-hidden="true"]', '[role="dialog"]', '[role="textbox"]',
  ".visually-hidden", ".cm-editor", ".project-rich-editor", ".project-rich-editor-preview", "[data-assistant-private]",
  ".sample-note-author", ".comment-card-copy > small", ".event-meta > span", ".deleted-event",
  ".comment-attachment-list", ".sample-note-attachments",
].join(",");
export function capturePageText(main: HTMLElement, path: string) {
  if (!readablePage(path)) return null;
  const limit = 12_000;
  const lines: string[] = [];
  let length = 0;
  const walker = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node instanceof Element) {
        if (node.matches(exclude)) return NodeFilter.FILTER_REJECT;
        if (node.matches(".sample-note-content, .comment-card-copy") && node.querySelector(".comment-upload-state")) {
          return NodeFilter.FILTER_REJECT;
        }
        if (node.parentElement?.matches("details:not([open])") && !node.matches("summary")) return NodeFilter.FILTER_REJECT;
        const style = window.getComputedStyle(node);
        if (style.display === "none" || (style.visibility !== "visible" && style.visibility !== "") || style.opacity === "0") {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent?.trim();
    if (!text || walker.currentNode.parentElement?.matches("details:not([open])")) continue;
    length += text.length + (lines.length ? 1 : 0);
    lines.push(text.slice(0, limit));
    if (length > limit) break;
  }
  if (!lines.length) return null;
  return { text: lines.join("\n").slice(0, limit).replace(/[\uD800-\uDBFF]$/, ""), clipped: length > limit };
}
