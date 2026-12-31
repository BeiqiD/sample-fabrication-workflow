import type { ReportDraft } from "./experiment-report";

const html = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const markdown = (value: string) => html(value).replace(/[\\*_[\]()|!~#\x60]/g, "\\$&")
  .replace(/^(\s*)([-+>]) /, "$1\\$2 ").replace(/^(\s*\d+)\. /, "$1\\. ");

const style = [
  "*{box-sizing:border-box}body{margin:0 auto;max-width:54rem;padding:3rem 6%;font:16px/1.6 system-ui,sans-serif;color:#182433;background:white;overflow-wrap:anywhere}",
  "header{font:600 12px/1.4 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#345b7d;border-bottom:2px solid;padding-bottom:.8rem}",
  "h1,h2,h3,h4{line-height:1.3;break-after:avoid}h1{font-size:2rem}h2{margin:2rem 0 .9rem;border-top:1px solid #bdcbd9;padding-top:1.25rem}",
  "h3{color:#345b7d;margin:1.6rem 0 .7rem}h4{margin:1.25rem 0 .5rem}p{margin:.4rem 0;white-space:pre-wrap}",
  ".entry{padding-left:1rem;border-left:3px solid #dee7f0}.continued{margin-left:1rem}figure{margin:1.4rem 0;break-inside:avoid}",
  "img{display:block;max-width:100%;max-height:26rem;object-fit:contain;margin:auto}figcaption{margin-top:.6rem;font-size:.9rem;color:#45586b;text-align:center}",
  "@media print{body{padding:0;font-size:10pt}h1{font-size:20pt}h2{break-after:avoid}img{max-height:12cm}@page{margin:18mm}}",
].join("");

// Only headings, list entries and exact figure tokens have structure. Both
// user edits and record contents are literal text, never HTML or image URLs.
export function formatReport(draft: ReportDraft) {
  const body: string[] = [];
  const lines: string[] = [];
  const images = new Map<string, string>();
  const used = new Set<number>();
  let title = "";
  for (const line of draft.text.split(/\r?\n/)) {
    const token = /^\[\[Figure ([1-9]\d{0,5})\]\]$/.exec(line);
    const number = Number(token?.[1]);
    const figure = token && draft.figures[number - 1];
    const heading = /^(#{1,4}) (.*)$/.exec(line);
    if (figure && !used.has(number)) {
      used.add(number);
      const data = figure.data && /^data:image\/(png|jpeg|gif|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(figure.data);
      const label = "Figure " + number + " · " + figure.caption + (data ? "" : " · Image unavailable or outside export limits");
      if (data) {
        const file = "images/figure-" + number + "." + data[1];
        images.set(file, data[2]);
        lines.push("", "![Figure " + number + "](" + file + ")");
        body.push('<figure><img alt="Figure ' + number + '" src="' + data[0] + '">');
      } else body.push("<figure>");
      lines.push("", markdown(label), "");
      body.push("<figcaption>" + html(label) + "</figcaption></figure>");
    } else if (heading) {
      const level = heading[1].length;
      if (!title && level === 1) title = heading[2];
      lines.push(heading[1] + " " + markdown(heading[2]), "");
      body.push("<h" + level + ">" + html(heading[2]) + "</h" + level + ">");
    } else if (line.startsWith("- ")) {
      body.push('<p class="entry">' + html(line.slice(2)) + "</p>");
      lines.push("- " + markdown(line.slice(2)));
    } else {
      const text = figure ? "See figure " + number : line;
      if (text.trim()) body.push((text.startsWith("  ") ? '<p class="continued">' : "<p>") + html(text) + "</p>");
      lines.push(markdown(text) + (text ? "  " : ""));
    }
  }
  const document = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + html(title || "Experiment report")
    + "</title><style>" + style + "</style></head><body><header>Sample fabrication · Experiment record</header>"
    + body.join("\n") + "</body></html>";
  return { html: document, markdown: lines.join("\n"), images };
}

export async function reportFile(format: "html" | "markdown", draft: ReportDraft) {
  const result = formatReport(draft);
  if (format === "html") return { blob: new Blob([result.html], { type: "text/html;charset=utf-8" }), extension: "html" };
  if (!result.images.size) return { blob: new Blob([result.markdown], { type: "text/markdown;charset=utf-8" }), extension: "md" };
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  zip.file("report.md", result.markdown);
  for (const [name, payload] of result.images) zip.file(name, payload, { base64: true });
  return { blob: await zip.generateAsync({ type: "blob" }), extension: "zip" };
}
