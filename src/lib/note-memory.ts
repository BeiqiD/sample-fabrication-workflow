import type { ApplicationOwner } from "./authentication-client";
import { checkpointKey } from "./browser-checkpoints";
import { createUuid } from "./uuid";

const ttl = 7 * 24 * 60 * 60 * 1000;
const drafts = "note-text-v1:";
const preference = "keep-note-text-v1";
const limit = 48;

export interface NoteCopy {
  id: string;
  at: number;
  body: string;
  targets: string;
  partial: boolean;
}

export function keepOnDevice(owner: ApplicationOwner): boolean {
  try {
    return !!owner.subject && owner.isCurrent() && localStorage.getItem(checkpointKey(preference, owner)) === "yes";
  } catch { return false; }
}

function decode(raw: string | null): NoteCopy | null {
  if (!raw || raw.length > 160_000) return null;
  try {
    const value = JSON.parse(raw) as NoteCopy;
    if (typeof value?.body !== "string" || !value.body.trim() || value.body.length > 20_000
      || typeof value.targets !== "string" || value.targets.length > 4096
      || typeof value.id !== "string" || !value.id || typeof value.partial !== "boolean"
      || !Number.isSafeInteger(value.at) || value.at > Date.now() || value.at <= Date.now() - ttl) return null;
    return value;
  } catch { return null; }
}

// Only inspect this signed-in account's independent note namespace. In
// particular, never evict a pending submission to make room for a draft.
function entries(owner: ApplicationOwner, storage: Storage) {
  owner.assertCurrent();
  const prefix = checkpointKey(drafts, owner);
  const valid: [string, string][] = [];
  for (let i = storage.length - 1; i >= 0; i--) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const raw = storage.getItem(key);
    if (raw && decode(raw)) valid.push([key, raw]);
    else storage.removeItem(key);
  }
  return valid;
}

export function pruneNotes(owner: ApplicationOwner) {
  if (!owner.subject || !owner.isCurrent()) return;
  try { entries(owner, sessionStorage); } catch { /* A composer will report a failed save. */ }
  try { entries(owner, localStorage); } catch { /* The tab can still work. */ }
}

export function setKeepOnDevice(owner: ApplicationOwner, enabled: boolean) {
  if (!owner.subject || !owner.isCurrent()) throw new Error("Check your sign-in.");
  const key = checkpointKey(preference, owner);
  // Enabling is a deliberate transfer of this tab's existing text. Disabling
  // moves it back into this tab. Never replace another tab's different draft.
  const from = enabled ? sessionStorage : localStorage;
  const to = enabled ? localStorage : sessionStorage;
  const moving = entries(owner, from);
  const existing = new Map(entries(owner, to));
  if (moving.some(([k, raw]) => existing.has(k) && existing.get(k) !== raw)
    || new Set([...existing.keys(), ...moving.map(([k]) => k)]).size > limit) {
    throw new Error("Resolve other saved drafts in this browser before changing storage.");
  }
  const added: [string, string][] = [];
  try {
    for (const [k, raw] of moving) {
      if (existing.has(k)) continue;
      to.setItem(k, raw);
      added.push([k, raw]);
    }
    if (enabled) localStorage.setItem(key, "yes");
    else localStorage.removeItem(key);
  } catch (error) {
    for (const [k, raw] of added) if (to.getItem(k) === raw) to.removeItem(k);
    throw error;
  }
  for (const [k, raw] of moving) if (from.getItem(k) === raw) from.removeItem(k);
  window.dispatchEvent(new Event("note-storage-changed"));
}

// A writer may replace or remove only the exact version it has seen.
// Closing a tab or unmounting an editor deliberately does not clear a copy.
export function noteSlot(owner: ApplicationOwner, source: string) {
  const key = checkpointKey(drafts + source, owner);
  const access = () => {
    owner.assertCurrent();
    if (!owner.subject || !source || source.length > 4096) throw new Error("Missing draft owner");
    return keepOnDevice(owner) ? localStorage : sessionStorage;
  };
  const read = () => decode(access().getItem(key));
  return {
    key, read,
    save(body: string, targets: string, partial: boolean, previous: NoteCopy | null) {
      const storage = access();
      if (!body.trim() || body.length > 20_000 || targets.length > 4096) throw new Error("Draft size");
      const current = decode(storage.getItem(key));
      if (current?.id !== previous?.id) throw new Error("Draft changed");
      if (!current && entries(owner, storage).length >= limit) throw new Error("Too many drafts");
      const value = { id: createUuid(), at: Date.now(), body, targets, partial };
      storage.setItem(key, JSON.stringify(value));
      return value;
    },
    remove(copy: NoteCopy) {
      const storage = access();
      if (decode(storage.getItem(key))?.id !== copy.id) return false;
      storage.removeItem(key);
      return true;
    },
  };
}
