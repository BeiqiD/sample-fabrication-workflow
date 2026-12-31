import type { ReportFigure } from "./experiment-report";
import type { ApplicationOwner } from "./authentication-client";

const MiB = 1024 * 1024;
export const imageLimit = 24;
const byteLimit = 16 * MiB;
const singleLimit = 4 * MiB;

// Only explicit same-origin app media routes. Do not resolve URLs in text,
// fetch linked files or accept provider locators, redirects or SVG content.
function allowed(url: string) {
  return url.length <= 2048 && /^\/api\/(?:file-assets\/[a-zA-Z0-9_-]+|assets\/[a-zA-Z0-9_./-]+)$/.test(url)
    && url.slice(1).split("/").every(part => part && part !== "." && part !== "..");
}
function format(bytes: Uint8Array) {
  const head = String.fromCharCode(...bytes.slice(0, 12));
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("GIF87a") || head.startsWith("GIF89a")) return "image/gif";
  if (head.startsWith("RIFF") && head.endsWith("WEBP")) return "image/webp";
  return null;
}

async function readImage(owner: ApplicationOwner, url: string, budget: number, signal: AbortSignal) {
  const response = await owner.fetch(url, { cache: "no-store", redirect: "error", signal });
  const type = response.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  const length = Number(response.headers.get("Content-Length"));
  if (response.status !== 200 || response.redirected || !response.body || length > budget ||
      !type || !/^image\/(png|jpeg|gif|webp)$/.test(type)) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > budget || signal.aborted) return null;
      chunks.push(value);
    }
  } finally {
    try { await reader.cancel(); } finally { reader.releaseLock(); }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  if (format(bytes) !== type) return null;
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const data = "data:" + type + ";base64," + btoa(raw);
  if (typeof Image !== "undefined") {
    const picture = new Image();
    picture.src = data;
    await picture.decode();
  }
  return { data, size };
}

export async function loadReportImages(input: ReportFigure[], owner: ApplicationOwner, signal: AbortSignal,
  progress: (done: number, total: number) => void) {
  const figures: ReportFigure[] = [];
  const cache = new Map<string, Awaited<ReturnType<typeof readImage>>>();
  let remaining = byteLimit;
  for (const { url, caption } of input) {
    signal.throwIfAborted();
    owner.assertCurrent();
    let data: string | undefined;
    if (url && allowed(url) && figures.length < imageLimit && remaining > 0) {
      if (!cache.has(url)) {
        try {
          const timeout = AbortSignal.timeout(10_000);
          cache.set(url, await readImage(owner, url, Math.min(singleLimit, remaining), AbortSignal.any([signal, timeout])));
        } catch {
          signal.throwIfAborted();
          owner.assertCurrent();
          cache.set(url, null);
        }
      }
      const image = cache.get(url);
      if (image && image.size <= remaining) {
        data = image.data;
        remaining -= image.size;
      }
    }
    signal.throwIfAborted();
    owner.assertCurrent();
    figures.push({ caption, url: null, data });
    if (figures.length <= imageLimit) progress(figures.length, Math.min(input.length, imageLimit));
  }
  return figures;
}
