# Current development capabilities

**2026-12-31 processing tools.** [Daily processing](./DAILY_PROCESSING_20261231.md)
adds browser recovery of note text and the last active workspace, a
comparison of current steps, editable offline reports and a searchable
task overview. The queue reads paged metadata through the existing sample
read surface. These features need no AI key or additional database migration.
The deployment rehearsal now exercises the workflow on isolated data.

**2026-12-21 browser pairing.** [MCP access](./MCP_BROWSER_ACCESS.md) connects
a local stdio client to a short-lived signed-in tab. Users can approve changes,
permit limited automatic text input and revoke access. The local client and
browser require the same computer. The hosted login and third-party client
experience still need a user trial.

**2026-12-21 note handling.** [Sample and processing notes](./NOTE_DRAFTS_20261221.md)
warn before losing unsent content. Shared comments retain their editor across
screen sizes. Individual step actions and accepted step comments refresh
the affected samples, including when checked columns change during a save.

**2026-12-16 assistant checkpoint.** The [opt-in assistant](./ASSISTANT_20261216.md)
uses reviewed text and a personal or shared API connection on the authenticated
Worker. The deployment rehearsal checks the preview with synthetic data. The
provider exchange has been exercised with controlled responses.

**2026-10-20 performance checkpoint:** The current change starts from integrated development `580cbf7` and addresses bounded task-list queries, failure-safe status polling, browser ZIP capacity/cancellation, Worker scheduler fairness and archive range reads. See [the implementation and qualification scope](./PERFORMANCE_READINESS_20261020.md). Migration25 is a reviewed Worker-only source extension; frozen Node catalogs and historical qualification retain their own scope. Its adopting candidate requires its own hosted checks.

Updated 2026-10-18. Development base `3965c906` includes the supported Recovery
frontend, genuine Recovery browser lifecycle, File Migration request recovery
and the Package/Recovery integration work merged through
[PR #317](https://github.com/BeiqiD/sample-fabrication-workflow/pull/317).
This is a development/review ledger, not production activation or release approval.
The open, non-draft [PR #315](https://github.com/BeiqiD/sample-fabrication-workflow/pull/315)
targets `main`. At review start, its current head and actual combined candidate
each had fifteen successful status contexts, with four successful main-target
workflows. The [main integration checkpoint](./MAIN_MERGE_READINESS.md) records
the corresponding full commit identities. The additional
[premerge repairs](./PREMERGE_HARDENING_20261018.md) passed all 16 complete local
verification leaves, eight genuine browser cases and three populated migration
scenarios on their repaired inputs. Their hosted results belong to their own
candidate; the previous passes do not qualify later changes.

Historical qualification remains separate:
[PR #313](https://github.com/BeiqiD/sample-fabrication-workflow/pull/313) passed its
four push/PR workflows and fifteen status contexts before that merge. Its hosted
checks and merge receipt remain separate from the local results below.

## Completed backend milestone

The bounded backend interoperability work through PRs #305–#312 is complete in
`v2/backend-foundation`; PR #312 merged as `abdc2d98541c01e887bbea540c50bb07a7e1cab5`.
It covers the recorded nonempty Node↔R2 Package pair, corruption/restart handling,
Worker V5 public/headed/planned cases, Node online/offline consumers, same-app
elapsed scheduling and drain/restart, and the positive planned inert handoff.
Each qualification retains its original source, archive producer, counts and limits.
These results do not establish complete Node self-hosting or deployed-provider acceptance.

## Current product boundaries

| Capability | Supported development behavior | Boundary |
| --- | --- | --- |
| Worker application | Installed SPA and existing Worker application routes | Actual deployed authentication, schema and providers require their own acceptance |
| Worker Storage Settings | Select available R2/S3 destinations for newly accepted uploads | Existing Files keep their recorded locations; selection does not copy historical data |
| File Migration | Explicit verified copy/publication jobs for selected existing Files | Provider availability, execution enablement and deletion protection remain server checks; no implicit migration from changing defaults |
| Research Package | Copy selected research graphs and payloads into a destination with fresh record identities and explicit dependency/naming rules | Package copy is not identity-preserving installation restore; retained immutable definitions follow their declared reuse/conflict rules |
| System Recovery | Validate an installation archive and restore into a qualified fresh target with identity-preserving recovery rules | Protected authority is quarantined/disabled, old jobs do not replay automatically, and target verification is not activation |
| Node V28 shared workflow | Explicitly admitted API routes and File/Package/Recovery runtime composition | Actual capabilities remain `fullReady:false`, `spa:false`, `generalFileLifecycle:false`, `imageBytes:false`; no installed Node SPA or Storage Settings route |
| Node Recovery-only | Native authenticated recovery/backup API and separate offline operator paths | No installed SPA; original-source resume is a separate proven operation, not target activation |

File Migration now distinguishes a rejected first acceptance from an uncertain
response. Exact read-only receipts reconcile accepted work; explicit replanning
after a checked rejection/absence retains the earlier identity. Generic 404s and
unknown responses keep the checkpoint. See the
[request-recovery scope and local qualification](./FILE_MIGRATION_REQUEST_RECOVERY.md);
the adopting PR records its own hosted checks and development integration.

The ordinary Worker source currently produces the V3 archive on its normal schema.
The separately qualified V5 path requires its admitted V28 schema/control state
(`collaboration_control.schema_version = 2`); archive capture selects that branch
explicitly. V3 compatibility and V5 acceptance are distinct. This ledger does not
claim that the ordinary installed Worker has been switched to V5.

## PR #313 recovery frontend policy

Worker requires explicit verified destination-profile mapping. Node retains
source-profile evidence and submits an empty mapping for inert LOCAL staging.
Node backups require fenced, drained maintenance, including historical backups;
maintenance is available without a configured target. A fresh target is still
required for target staging. Node recovery-target/ledger cleanup is unavailable;
eligible backup/upload cleanup keeps its existing admission rules.

Recovery-only Node can explicitly resume the original source after a proven
completed backup/release with the recovery executor paused. The UI retains the
original request, release, backup and generation for lost-response reconciliation.
Maintenance release itself is not a resume receipt. The accepted source-resume
receipt keeps shadow and File jobs paused and makes no binding cutover or job replay.
Shared-workflow Node does not expose that separate source-resume action.

## Verification and the next finite gate

PR #313 local results remain separate: **72 mounted tests**, **42 client/contract/
Worker-route tests**, **two genuine native capability cases**, and **seven local
Chromium cases using explicit HTTP fixtures**. Type checks and Worker/Node builds
also passed. The browser fixtures simulate archives, executor progress and target
proof; they are not genuine browser-driven restore or an installed Node SPA.

**Local genuine Worker browser lifecycle passed.**
The actual current24 V3 path passed at 1280/light and 390/dark with separate local
D1/R2 sources and fresh targets. Each case exercised browser backup, actual ZIP
download/upload, preview, explicit mapping, inert recovery and verified report.
Independent reads checked the observed sample/event rowids and cells, exact PNG
bytes and repaired File binding, original source authority state, and disabled
target execution. Read-only Storage/Migration/Data/Recovery navigation reopened
the original verified report without another mutation. These are two new genuine
local browser cases, separate from PR313's seven HTTP-fixture cases. See the
[qualification and repeatable command](./GENUINE_WORKER_RECOVERY_BROWSER.md).
The follow-on [PR #314](https://github.com/BeiqiD/sample-fabrication-workflow/pull/314)
adds repeatable automation and records its own candidate-specific hosted results;
local passes and PR313's checks do not qualify a later candidate.
Only observed defects require product changes. Keep heavy checks local/GitHub CI;
the minimal Cloudflare bundle/upload path is unchanged.

Two genuine Package browser cases now cover nonempty ZIP copy/import, original
and fresh identities/bytes, existing-import reuse, real committed-response loss
and read-only navigation. Two actual-built-version browser cases cover retired
lazy JS/CSS, explicit focus/reload with URL/theme retention and queued-request
continuity. Three actual local Wrangler scenarios cover populated current-prefix
upgrade, direct unchanged SQL, ledger-fault rollback and exact retry, reopened
state and no-op. Their original local results and the explicit native-health
query limitation are recorded in the main integration checkpoint.

Package and Recovery now preserve unknown acceptance through reloads and retries;
only strict request-bound absence envelopes permit the explicit retry path.
Definite first rejection can return to fresh planning while retaining the full
earlier intent. Async denial, stale polls and damaged-history admission are
covered. Export jobs show source links; only completed imports claim a new copy.
These fixes retain actor/privacy, maintenance and original-source-resume fences.

PR #315 carries enabled/deferred capabilities and ancestry/handoff notes.
Its current main-target CI remains separate from local qualification and the
adopting development PR's checks. A prepared proposal does not authorize a main
merge or close physical-device, other-engine or deployed-provider release gates.

## Selected 6A6 / 6B acceptance

Remaining external scope includes relevant physical touch/OS IME, other supported
browser engines, authenticated serving/schema and old-document/new-serving-version
handover, real configured providers and enabled migration/import/recovery operations,
plus operational rehearsal and representative real-data performance. Local fixtures,
structural gates and native factory tests do not substitute for those results.
Unqualified capabilities stay unavailable/deferred under effective server admission.
No production deployment, remote migration, provider activation or real production
File movement is granted by this development checkpoint.

## Reading historical records

Older roadmap sections, the Phase5F baseline map and dated qualification records
retain their original source identities, open items, failures, pending checks and
counts. Their historical Node Package/nonempty-copy gaps must not be read as
current missing implementation after PRs #305–#312. Use this ledger and the latest
dated Product Roadmap checkpoint for current work; do not rewrite old receipts or
combine unrelated test totals into whole5F, complete portability or release approval.
