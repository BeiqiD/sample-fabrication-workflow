import { describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import type { SampleNote } from "./sampleNotes";
import type { ApplicationOwner } from "./authentication-client";
import { createExperimentReport, reportTextLimit } from "./experiment-report";
import { processingDetail } from "../processing-test-fixture";
import { formatReport, reportFile } from "./report-export";
import { imageLimit, loadReportImages } from "./report-images";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+MxGU9wAAAABJRU5ErkJggg==";
const raster = (mime = "image/png", content = png) => new Response(Buffer.from(content, "base64"), {headers:{"Content-Type":mime}});
const data = "data:image/png;base64," + png;
const figures = [{ url: "/api/assets/imports/owner/img.png", caption:"Etch A" }];
const options = { images:true, plans:true, comments:true };
const at = new Date("2026-12-16T00:00:00.000Z");
const blankNote = {
  kind: "sample_record", status: "ready", body: "Sample observation", createdAt: at.toISOString(),
  images: [], attachments: [],
} as unknown as SampleNote;
const fakeOwner = (fetch: ApplicationOwner["fetch"], assertCurrent: ApplicationOwner["assertCurrent"] = vi.fn()) =>
  ({ fetch, assertCurrent }) as ApplicationOwner;

describe("editable experiment records", () => {
  it("uses current steps in order and includes only selected published observations", () => {
    const sample = processingDetail("a");
    const [run] = sample.runs;
    const [step] = run.steps;
    step.comments = [
      {id:"1",scope:"common",operationGroupId:null,body:"Shared observation\n[[Figure 1]]",assetKey:"photo.png",actorEmail:"user@example.invalid",createdAt:"date"},
      {id:"2",scope:"individual",operationGroupId:null,body:"Draft note",assetKey:null,status:"draft",actorEmail:null,createdAt:"date"},
    ];
    step.toolName = "Chamber B";
    step.plannedToolName = "Chamber A";
    step.deviationNote = "Tool change";
    step.plannedImages = [{assetId:"native-a",fileId:"not a link",url:"/api/file-assets/native-a"}];
    step.executionImageKeys = ["assets/a.png"];
    run.steps.push({...step,id:"retired",title:"Obsolete",planStatus:"superseded"},
      {...step,id:"measurement",entryKind:"metrology",origin:"ad_hoc",position:2,commentsText:"45 nm",comments:[],plannedImages:[],executionImageKeys:[]});
    const sources = [{sample,runs:[run],sampleNotes:[blankNote, {...blankNote, body:"Failed",status:"failed" as const}]}];
    const draft = createExperimentReport(sources, options, at);
    expect(draft.text).toContain("0 blocked · 0 in progress · 2 pending");
    expect(draft.text).toContain("Shared observation\n  [[Figure 1]]");
    expect(draft.text).toContain("Sample observation");
    expect(draft.text).toContain("Planned tool · Chamber A");
    expect(draft.text).toContain("Tool · Chamber B");
    expect(draft.text).toContain("Deviation · Tool change");
    expect(draft.text).toContain("Measurement · 45 nm");
    expect(draft.text).not.toMatch(/Obsolete|Draft note|example.invalid|Failed|native-a|photo.png|\/api\//);
    expect(draft.figures.map(f => f.url)).toEqual(["/api/file-assets/native-a","/api/assets/assets/a.png","/api/assets/photo.png"]);
    const minimal = createExperimentReport(sources, {images:false,plans:false,comments:false}, at);
    expect(minimal.figures).toEqual([]);
    expect(minimal.text).not.toMatch(/Chamber A|Shared observation|\[\[Figure/);
  });

  it("treats untrusted markup as literal text, uses only referenced figures, and caps repeated tokens", async () => {
    const draft = {
      text: '# Wafer <script>alert("hi")</script>\n- Text ![x](https://example.invalid)\n[[Figure 2]]\n[[Figure 2]]\n[[Figure 3]]',
      figures: [{url:null,caption:"removed",data}, {url:null,caption:"Picture <test>",data},
        {url:null,caption:"Broken",data:'data:image/svg+xml;base64,AA==" onerror="alert(1)'}],
    };
    const result = formatReport(draft);
    expect(result.html).not.toMatch(/<script|<test>|onerror|removed|<a /);
    expect(result.html.match(/<img /g)).toHaveLength(1);
    expect(result.html).toContain("Image unavailable");
    expect(result.markdown).not.toContain("![x](https");
    expect(result.markdown).toContain("images/figure-2.png");
    expect(result.html).toContain("default-src 'none'");
    const standalone = await reportFile("html",draft);
    expect(await standalone.blob.text()).toEqual(result.html);
    const bundle = await reportFile("markdown", draft);
    expect(bundle.extension).toBe("zip");
    const zip = await JSZip.loadAsync(await bundle.blob.arrayBuffer());
    expect(await zip.file("report.md")!.async("string")).toBe(result.markdown);
    expect(await zip.file("images/figure-2.png")!.async("base64")).toBe(png);
    expect(zip.file("images/figure-1.png")).toBeNull();
    expect((await reportFile("markdown",{text:"# Title",figures:[]})).extension).toBe("md");
  });

  it("rejects overlong exports explicitly", () => {
    const sample = processingDetail("a");
    sample.runs[0].steps[0].notes = "𐀀".repeat(reportTextLimit / 2);
    expect(() => createExperimentReport([{sample,runs:sample.runs}], options)).toThrow("Choose fewer runs");
  });
});

describe("bounded authenticated report media", () => {
  it("deduplicates reads, strips URLs and limits the image count", async () => {
    const read = vi.fn(async () => raster());
    const result = await loadReportImages(Array(imageLimit + 4).fill(figures[0]), fakeOwner(read), new AbortController().signal, vi.fn());
    expect(read).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledWith(figures[0].url,expect.objectContaining({redirect:"error",cache:"no-store"}));
    expect(result.filter(f => !!f.data)).toHaveLength(imageLimit);
    expect(result.every(f => f.url === null)).toBe(true);
    expect(result[0].data).toBe(data);
  });
  it("never fetches external URLs, ambiguous paths or general application endpoints", async () => {
    const urls = [null,"https://invalid.local/api/assets/a","//invalid.local/x","/api/identity","/api/assets/../identity",
      "/api/assets/%2e%2e/identity","/api/assets/x?key=y","/api/file-assets/a/b","/api/assets/\\x","data:image/png;base64,AA=="];
    const read = vi.fn();
    const result = await loadReportImages(urls.map(url => ({url,caption:"Test"})),fakeOwner(read),new AbortController().signal,vi.fn());
    expect(read).not.toHaveBeenCalled();
    expect(result.every(f => !f.data)).toBe(true);
  });
  it("marks missing, oversized, corrupt, unsupported and interrupted pictures and keeps later valid figures", async () => {
    const read = vi.fn().mockResolvedValueOnce(new Response("gone",{status:404}))
      .mockResolvedValueOnce(new Response(new Uint8Array(4*1024*1024+1),{headers:{"content-type":"image/png"}}))
      .mockResolvedValueOnce(raster("image/png","AAAA")).mockResolvedValueOnce(raster("image/svg+xml"))
      .mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(raster());
    const result = await loadReportImages(Array.from({length:6},(_,i) => ({url:"/api/file-assets/native-"+i,caption:"Step"})),
      fakeOwner(read),new AbortController().signal,vi.fn());
    expect(result.map(f => !!f.data)).toEqual([false,false,false,false,false,true]);
  });
  it("stops on account change or cancellation before delivering bytes", async () => {
    const controller = new AbortController();
    let current = true;
    const owner = fakeOwner(async () => { current = false; return raster(); }, () => { if (!current) throw new Error("Owner changed"); });
    await expect(loadReportImages(figures,owner,controller.signal,vi.fn())).rejects.toThrow("Owner changed");
    controller.abort();
    const read = vi.fn();
    await expect(loadReportImages(figures,fakeOwner(read),controller.signal,vi.fn())).rejects.toMatchObject({name:"AbortError"});
    expect(read).not.toHaveBeenCalled();
  });
});
