import { object, validToolCall } from "../../integrations/mcp/tool-spec.ts";
import type { SampleDetail } from "../../shared/types";
import type { ApplicationOwner } from "./authentication-client";
import { checkPermission, propose, readRecord, Refusal, RevisionConflict, samplePath, savedAsRequested,
  type Access, type Arguments, type Difference, type Grant, type Proposal } from "./mcp-records";

export interface Review {
  changeId: string;
  destination: string;
  changes: Difference[];
  expires: number;
}
type Outcome = "pending" | "saving" | "saved" | "rejected" | "expired" | "conflict" | "unknown" | "failed";
type Pending = { review: Review; grant: Access; name: string; args: Arguments; original: Proposal };
export interface SessionOptions {
  owner: ApplicationOwner;
  grants: Grant[];
  expires: number;
  autoSave: boolean;
  onReview(review: Review | null): void;
  onActivity(message: string): void;
}
const unknown = "The write may have reached the app. Further writes are paused. Check the record before pairing again.";

export async function checkBrowserAccess(owner: ApplicationOwner, signal: AbortSignal) {
  if (!owner.subject?.startsWith("access:")) return false;
  const response = await owner.fetch("/api/mcp/session", { signal, cache: "no-store" });
  const result: unknown = response.ok && await response.json();
  return owner.isCurrent() && object(result) && result.available === true;
}

/** One private instance per tab connection. The remote never supplies a grant,
 * a URL, raw HTTP fields or an approval. Only local UI events reach decide(). */
export class McpSession {
  private readonly access: Access[];
  private readonly controller = new AbortController();
  private readonly outcomes = new Map<string, Outcome>();
  private pending?: Pending;
  private reviewTimer?: ReturnType<typeof setTimeout>;
  private saving = false;
  private paused = false;
  private readonly options: SessionOptions;

  constructor(options: SessionOptions) {
    this.options = { ...options };
    this.access = options.grants.map(g => ({ ...g, target: crypto.randomUUID(), permissions: [...g.permissions] }));
  }

  active() {
    return !this.controller.signal.aborted && this.options.owner.isCurrent() && Date.now() < this.options.expires;
  }
  close() {
    this.controller.abort();
    clearTimeout(this.reviewTimer);
    this.pending = undefined;
    this.outcomes.clear();
  }
  private check() {
    if (!this.active()) throw new Refusal("Connection ended.");
  }
  private signal() {
    this.check();
    return AbortSignal.any([this.controller.signal, AbortSignal.timeout(12_000)]);
  }
  private async authorize() {
    if (!await checkBrowserAccess(this.options.owner, this.signal()).catch(() => false)) {
      this.close();
      throw new Refusal("Browser authorization is unavailable.");
    }
    this.check();
  }
  private async detail(grant: Access) {
    const response = await this.options.owner.fetch(samplePath(grant), { signal: this.signal(), cache: "no-store" });
    if (!response.ok) throw new Refusal("Record unavailable. Check access in the browser.");
    const detail = await response.json() as SampleDetail;
    this.check();
    return detail;
  }

  async call(name: string, args: unknown): Promise<object> {
    if (!validToolCall(name, args) || name === "pair_browser") throw new Refusal("Invalid request.");
    await this.authorize();
    if (name === "list_grants") {
      return { expiresAt: new Date(this.options.expires).toISOString(), review: this.options.autoSave ? "status changes" : "all writes",
        grants: this.access.map(({ target, runId, permissions, label }, index) =>
          ({ target, number: index + 1, kind: runId ? "run" : "sample", label, permissions: ["read", ...permissions] })) };
    }
    if (name === "check_change") {
      const changeId = String(args.changeId);
      if (this.pending?.review.changeId === changeId && Date.now() >= this.pending.review.expires) this.resolveReview("expired");
      const status = this.outcomes.get(changeId);
      if (!status) throw new Refusal("Unknown change for this connection.");
      return { changeId, status, ...(status === "unknown" ? { message: unknown } : {}) };
    }
    const grant = this.access.find(g => g.target === args.target);
    if (!grant) throw new Refusal("Choose a target from list_grants.");
    checkPermission(grant, name, args);
    const sample = await this.detail(grant);
    if (name === "read_record" || name === "read_notes") {
      const result = readRecord(sample, grant, name, args);
      this.options.onActivity((name === "read_notes" ? "Read notes" : "Read record") + " · " + grant.label);
      return result;
    }
    if (this.paused) throw new Refusal(unknown);
    if (this.pending || this.saving) throw new Refusal("Finish the current change before requesting another.");
    const original = propose(sample, grant, name, args);
    const { destination, changes } = original;
    const review = { changeId: crypto.randomUUID(), destination, changes, expires: Math.min(Date.now() + 120_000, this.options.expires) };
    const change = { grant, name, args: { ...args }, original, review };
    if (this.outcomes.size >= 32) this.outcomes.delete(this.outcomes.keys().next().value!);
    if (this.options.autoSave && name !== "change_status") {
      const status = await this.save(change);
      return { changeId: review.changeId, status };
    }
    this.pending = change;
    this.outcomes.set(review.changeId, "pending");
    this.reviewTimer = setTimeout(() => this.resolveReview("expired"), Math.max(0, review.expires - Date.now()));
    this.options.onReview(review);
    return { changeId: review.changeId, status: "pending", message: "Ask the user to review in the paired tab. Nothing saved yet." };
  }

  private resolveReview(status: Outcome) {
    if (!this.pending) return;
    const { changeId, destination } = this.pending.review;
    this.outcomes.set(changeId, status);
    this.pending = undefined;
    clearTimeout(this.reviewTimer);
    this.options.onReview(null);
    if (status !== "saving") this.options.onActivity((status === "expired" ? "Expired" : "Rejected") + " · " + destination);
  }
  async decide(changeId: string, approve: boolean) {
    const change = this.pending;
    if (!change || changeId !== change.review.changeId || !this.active()) return;
    if (Date.now() >= change.review.expires) return this.resolveReview("expired");
    if (!approve) return this.resolveReview("rejected");
    this.resolveReview("saving");
    try {
      await this.save(change, true);
    } catch (error) {
      if (this.active()) this.options.onActivity(error instanceof Refusal ? error.message : "Unable to save. Check the record in the app.");
    }
  }

  private async save(change: Pending, recheck = false): Promise<Outcome> {
    const { grant, name, args, original, review } = change;
    this.saving = true;
    this.outcomes.set(review.changeId, "saving");
    let dispatched = false, acknowledged = false;
    try {
      if (recheck) {
        await this.authorize();
        const latest = propose(await this.detail(grant), grant, name, args);
        if (JSON.stringify(latest) !== JSON.stringify(original)) throw new RevisionConflict();
      }
      const signal = this.signal();
      if (Date.now() >= review.expires) throw new Refusal("Review expired.");
      dispatched = true;
      const response = await this.options.owner.fetch(original.path, {
        method: original.method, body: JSON.stringify(original.body), signal, cache: "no-store",
        headers: { "Content-Type": "application/json" },
      });
      if (response.status === 409 || response.status === 404) throw new RevisionConflict();
      if (response.status >= 400 && response.status < 500) throw new Refusal("The app refused this change.");
      const receipt: unknown = response.ok && await response.json();
      if (!object(receipt) || receipt.ok !== true) throw new Error();
      acknowledged = true;
      if (!savedAsRequested(await this.detail(grant), grant, name, args, receipt)) throw new Error();
      this.check();
      this.outcomes.set(review.changeId, "saved");
      this.options.onActivity("Saved " + review.changes.map(row => row.field).join(", ") + " · " + review.destination);
      return "saved";
    } catch (error) {
      const uncertain = acknowledged || dispatched && !(error instanceof Refusal);
      if (uncertain) this.paused = true;
      const status = uncertain ? "unknown" : error instanceof RevisionConflict ? "conflict" : "failed";
      if (this.active()) {
        this.outcomes.set(review.changeId, status);
        if (!recheck) this.options.onActivity(uncertain ? unknown : "Change refused · " + review.destination);
      }
      throw uncertain ? new Refusal(unknown) : error instanceof Refusal ? error : new Refusal("Could not verify this record. Nothing sent.");
    } finally {
      this.saving = false;
    }
  }
}
