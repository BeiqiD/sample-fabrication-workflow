# Product goal and roadmap

**2026-12-31 daily processing.** The [daily processing guide](./DAILY_PROCESSING_20261231.md)
covers five additions to the development build. Users can recover unsent
note text, resume a specific step, compare samples, prepare a report and
find open work across active runs. The next acceptance check is a signed-in
trial with disposable records on the test Worker, including a physical phone.
Check shared draft targets and printed figures before extending these tools.

**2026-12-21 scoped MCP access.** A [local MCP client](./MCP_BROWSER_ACCESS.md)
can pair with an authenticated browser tab for specific samples and runs.
Readers, text edits, note additions and status proposals have separate controls.
The tab owns approval and verifies saves. Next, check a real signed-in browser
with synthetic records. Remote OAuth clients and project or template editing
remain separate work.

**2026-12-21 notes and processing.** Sample and step notes now warn before
navigation or actions that would discard drafts. Shared notes survive the
phone layout change. In the [eight-sample check](./NOTE_DRAFTS_20261221.md),
five common operations needed nine processing reads in total, down from forty.
Physical phone testing and a signed-in hosted check remain open.

**2026-12-16 optional AI assistant.** The [Worker assistant](./ASSISTANT_20261216.md)
supports direct questions and summaries of user-reviewed page text or selected
project and sample excerpts. A user can place a reply into an empty individual
note or a new project draft. The existing editor owns saving. A live provider
trial with synthetic text is the next check. Any future conversational actions
that change records need separate permissions, stale-data checks, confirmation
and verification of the saved result.

**2026-12-16 daily processing.** The active run names the first unfinished
step and its sample. View step and Write note go directly to that cell without
altering the checked columns. The [browser check](./PROCESSING_SHORTCUTS_20261216.md)
covers single and multi-sample operation, narrow displays and retained drafts.

**2026-12-16 sample and first-process checkpoint.** Phase 5F now covers
finding a stored sample, correcting a new sample before saving and returning
to a filtered page after viewing its history or processing workspace. An
empty process library offers workbook import and a route back to the picker.
Starting a run still requires explicit confirmation. The
[development check](./SAMPLE_DIRECTORY_ACCEPTANCE_20261216.md) records the
screen sizes, failure cases and remaining device and hosted checks.

**2026-12-15 development build checkpoint.** The File consumer capacity test
reuses one SQLite statement per fixture for all 20,001 imports. The single
snapshot query checks the combined inventory once to stay within SQLite 3.54's
cursor limit. Tests cover the inclusive row and byte limits and empty payloads
on overflow within the original 20-second deadline. The orphan ledger uses
fixed R2 and managed storage predicates to avoid recompiling the retention
query for each of the 100 candidates. Both stores keep their own recovery
holds even when their object keys match.

Six [Worker test suites](./SOURCE_CI_FIXTURE_COST_ACCEPTANCE.md#2026-12-15-delivery-checks)
use the same helper to copy a verified empty database through migration `0018`.
FabuBlox also retains the `0017` image for the historical import tests.
The historical backup comparison takes its own verified `0018` copy from
the pinned 22-migration chain. Each copy runs later migrations independently
to preserve distinct installation identities. Test deadlines are unchanged.

The [research package snapshot](./FP4_RESEARCH_PACKAGES.md#selective-snapshot-queries)
uses role-specific traversal to stay within both SQLite 3.54 and native D1
query limits. Preview now makes six reads in one primary batch. Capture
retains its atomic File holds and the existing 1,200-record limit.

The delivery branch updates Hono, React Router, Vite and Vitest within
their current minor versions. Scoped Undici and WebSocket overrides keep
the pinned Cloudflare toolchain together. Both the full and production-only
npm audits reported zero findings on the revised lockfile on 2026-12-15.

The deployment rehearsal checks binding agreement, signed D1 readiness,
workbook import, sample evidence and ZIP readback on the release build.
It compares the prepared Worker bytes and records build checksums that can
be compared across checkouts. All five delivery workflows use pinned Node 24
actions. Pushes to the delivery branch run the [20-case browser matrix](../scripts/qa/phase5f/README.md)
alongside Verify and Project Map performance. Recovery browser and main
readiness run the recovery, two-version handover and populated migration
checks on changes to their watched paths. Track the actual serving
version and authenticated acceptance through the development runbook.
[Deployment checks](./DEPLOYMENT.md#3-connect-the-fork-to-cloudflare-workers-builds) ·
[Development handoff](./V3_DEVELOPMENT_INTEGRATION_RUNBOOK.md)

**2026-10-20 pre-merge storage onboarding implementation candidate:** Conditional first-S3 seed setup, versioned key derivation, legacy-keyring compatibility and the staged storage UI are implemented. Bootstrap R2 (and the future self-hosted LOCAL default) require no encryption seed. Local focused checks and a genuine Worker configuration-reload probe passed; current candidate browser/complete hosted qualification and real AWS/deployed acceptance remain separate gates. See the [setup and recovery guide](./STORAGE_ONBOARDING.md) and [finite release gate](#pre-merge-storage-administration-onboarding-p0-for-315).

**2026-10-20 performance checkpoint:** The current change starts from integrated development `580cbf7` and addresses bounded task-list queries, failure-safe status polling, browser ZIP capacity/cancellation, Worker scheduler fairness and archive range reads. See [the implementation and qualification scope](./PERFORMANCE_READINESS_20261020.md). Migration25 is a reviewed Worker-only source extension; frozen Node catalogs and historical qualification retain their own scope. Its adopting candidate requires its own hosted checks.

**Current development scope — 2026-10-18:** [Capability ledger](./CURRENT_DEVELOPMENT_CAPABILITIES.md).
The bounded backend milestone through #312, recovery frontend work in #313–#314,
File Migration request recovery in #316, and Package/Recovery integration fixes
in #317 are integrated at development base `3965c906`.
The open, non-draft [#315](https://github.com/BeiqiD/sample-fabrication-workflow/pull/315)
has successful baseline main-target checks; full source identities are recorded
in the [main integration checkpoint](./MAIN_MERGE_READINESS.md).
A further [premerge review and repair](./PREMERGE_HARDENING_20261018.md) on
`codex/pr315-premerge-hardening` covers account-bound browser
recovery state, final publication/cleanup authorization, original S3 operation
settlement, dependency security and actual combined-candidate CI coverage.
All 16 complete local verification leaves, eight genuine browser cases and
three populated migration scenarios passed on the repaired inputs. Hosted
qualification remains tied to each actual pushed/PR candidate; earlier passing
tests remain evidence for their original sources. The earlier two genuine Package browser
cases, two actual-built-version handover cases and three populated current-chain
Wrangler cases keep their recorded scopes.
Physical-device, other-engine and deployed-provider acceptance remain operational
release gates. Older dated sections retain historical status.

**Supported recovery frontend development checkpoint — 2026-10-15.**
PR #312 completed the bounded Node/Worker backend milestone at `abdc2d98`;
its post-merge Verify, Project Map, all 15 contexts and Cloudflare check passed.
The next slice aligns the recovery page with explicit server policy:

- Worker recovery keeps explicit destination-profile mappings and planned-only
  maintenance. Node recovery preserves source-profile evidence and submits an
  empty mapping for the inert local target.
- Recovery-only Node can fence and back up without a configured target. All Node
  backups require a drained fence. Target staging still requires a fresh target.
- Node recovery targets and verification ledgers cannot be cleaned up from this
  page. Eligible backup/upload cleanup remains available.
- Recovery-only Node exposes original-source resume as an independent operation
  after a completed backup and accepted release. The recovery executor must be
  paused. Reload and retry retain the exact request, release, backup and
  generation; maintenance release never acts as a resume receipt. Page reads
  finish before source resume, and polling pauses while that operation is pending.

[The supported matrix and verification scope](./RECOVERY_FRONTEND_SUPPORTED_MATRIX.md)
separate mounted UI, local Chromium HTTP fixtures and genuine native API checks.
Node V28 still advertises `spa: false`; a built-client fixture is not an installed
Node SPA. Storage Settings currently selects available Worker R2/S3 destinations
for **new uploads**. Existing file locations remain authoritative; this slice
adds no Node LOCAL web selector or implicit migration.

The frontend slice is a development change. Final verification and its own
qualified development integration precede a reviewable `main` candidate. The
Cloudflare build stays unchanged; heavyweight verification remains local/CI.

**Bounded Node/Worker interoperability development checkpoint — 2026-10-14.**
The current development milestone covers the named Node/SQLite/LOCAL and native
Worker/D1/R2 Package and V5 Backup/Recovery paths. Each original result retains
its own actual source, archive producer and first-close proof; no older pass is
retagged as a new head.

| Bounded acceptance | Exact-source result |
| --- | --- |
| Bidirectional Package and copy faults | Merged #305 retains the genuine 15-File R2→Node and Node→R2 pair. Merged #306 retains the final-byte corruption refusal and verified-copy process restart with exactly-once graph publication. |
| Worker V5 public, headed and planned paths | Merged #310 preserves `0679be77`: its original dedicated 15-stage pipeline passed all 18 cases, including natural Comment/Run Step headed round trips and original revoke/deadline controls. The separate genuine planned one-case, three-distinct-D1 result remains at `7545713e`. Frozen V26/V3 compatibility stays separate. |
| Node target, authority and held-R2 consumers | `b3fdd028`: eight original target/fault/consumer cases and the strengthened original live-owner case passed with original process/provider/Native closure. The held-R2 archive remains producer `62ac1d54`; current online and fixed offline CLI consumers preserve exact typed rows/rowids, payloads and protected/local history. |
| Same-app elapsed cadence and restart | `b3fdd028`: all eight original shared-workflow cases passed. They cover prepared Package logout/same-cookie refusal, original archive Response EOF/cancel and scheduled Recovery ACK drain on SIGTERM, completed-POST revocation, real 120-second File/Package/Recovery slots and nonzero cursor restart. Original child wait and closure are proven; the earlier B6 cursor failure remains attached to its old attempt. |
| Same-app maintenance and positive planned handoff | `15bd88d2`: one genuine same-parent case passed. The original File body/read ACK and source lease remained held; new source writers were denied and final fencing waited for that original ACK. A changed existing recipe-family name in the same window refused final handoff; exact restoration then admitted the positive planned inert handoff. Complete target typed image/rowids, payloads, absent protected authority and original Native/lease/HTTP closure passed. |
| Qualified development integration | #311 merged into `v2/backend-foundation` as `11f2ea94` after all four own Verify/Project Map workflows, all 15 contexts and the original dedicated two-case target pipeline passed. The P7 QA/documentation successor carries this checkpoint. Its own four Verify/Project Map workflows and all 15 contexts are the pre-merge gates; its qualified development merge provides the final milestone integration. #311 post-merge results retain their separate scope. |

The first target case has a new bounded 180-second QA allowance; the second
retains 90 seconds. Its old 120-second failures and the environment-interrupted
first wrapper with unproven closure remain recorded as their original failures.
The real 60-second kernel, HTTP 5-second limit and product 120-second cadence
stay unchanged. P7 uses the genuine same-parent factory and its original
one-shot method; it does not claim compiled-main invocation or elapsed cadence.
The separate P8 results provide the actual elapsed-slot evidence.

The named bounded software/native acceptance is complete at the recorded
scopes. The bounded goal closes after those Native results and successful own
CI/development merge of this QA/documentation successor. This checkpoint travels
with that successor; its qualified merge is the final integration step.

Targets retain default-off executors and absent protected authority. The source
remains maintenance-fenced with its source executors off; the closed source was
observed through an actual read-only Native handle with unchanged durable main
hash/inode. No operating-system read-only enforcement, running-app binding
change or automatic activation is inferred.

The next finite development work is frontend closure against the enabled
supported matrix, followed by a reviewable `main` candidate. Physical-device,
other-engine, authenticated deployed-provider and release/activation acceptance
retain their separate boundaries. Production `main` merge, deployment, remote
migration, provider activation and real production file movement are not granted
by this checkpoint. Heavy checks remain local/GitHub CI; the Cloudflare path
remains configuration, one bundle and upload.

**Bounded Worker V5 development checkpoint — 2026-10-14.**
[PR #309](https://github.com/BeiqiD/sample-fabrication-workflow/pull/309) merged as
[`04666ebf`](https://github.com/BeiqiD/sample-fabrication-workflow/commit/04666ebf78f095e1e0f3255024dd570f896ada2c).
Its four own Verify/Project Map workflows and all 15 contexts passed. The actual
post-merge [Verify](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38495703078)
and [Map](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38495703172),
all 15 contexts and the registered Cloudflare check also succeeded.

| Current slice | Exact-source evidence and remaining boundary |
| --- | --- |
| Worker V5, bounded P10–P12 paths | `7545713e`: all 18 original cases and the separate original planned case passed. Named LOCAL/R2, natural Comment and Run Step headed paths preserve complete typed history, payloads and original closure; restored capabilities remain inert. This does not close arbitrary-provider, activation or elapsed-cadence acceptance. |
| NULL-key hold regression | `99459475`: the original backup suite passed 13 cases, comprising the unchanged 10 and three added isolated SQLite installer/rollback regressions. These SQL cases do not establish a complete public V5 workflow. |
| Dedicated Worker workflow | `16a8c89f`: SOURCE-reviewed workflow now runs all 15 original controller stages in order and exports only 30 explicit closed receipt/diagnostic paths. Its enclosing 75-minute job allowance preserves every original stage/case/kernel/cadence budget. Dedicated push and CI for the next Worker draft remain pending. |
| Node P8 composition | `b6b839a2`: eight bounded original local case passes are recorded. The first cursor failure remains attached to its original attempt; the broader current composition/restart acceptance stays open. |
| Current Node target | `9ef25c17`: the original first 120-second case failed; the second remains pending at this checkpoint. Source guard/performance work is ongoing and has no passing or resolved-cause claim. This private Node follow-on is outside the next Worker draft. |

Each result retains its own head and scope. The 754 Worker pass and 994 QA pass
are not retagged as a 16a runtime or hosted CI pass. Earlier failures, frozen
V1–V3 readers, protected/local-history boundaries and the P1–P12/F1–F6 matrix
remain recorded. The wider Node/Worker goal, frontend enabled-matrix acceptance
and release review remain open.

Next actions are finite:

1. Publish the reviewed Worker draft and run its complete original dedicated
   pipeline; review exact-source counts and original closure before a CI claim.
2. Finish the current Node target and remaining P/F gates under the unchanged
   original budgets, with separate source and runtime qualification of any
   guard changes; retain the first failures and pending cases.
3. Close the supported frontend matrix, then prepare a reviewable `main`
   candidate. This checkpoint grants no production merge, deployment, remote
   migration, provider activation or automatic cutover.

**Finite Node online/offline target SOURCE checkpoint — 2026-10-13.**
The user has resumed the bounded Node↔native R2 Package/Backup interchange and
online Recovery goal before frontend closure and a reviewable main candidate.
This successor starts from qualified development `48be3389` and adds only the
original online/offline target's whole-V5-validated `backupHoldOwner` propagation,
its required local destination verifier prerequisite, the V28-only audited
LOCAL→R2 recovery-evidence codec prerequisite and exact offline restorer manifest
pin, nine original Native read statement reuse plus meaningful migration
regressions, and isolated target QA.
Old default formats, migration/activation choices and roadmap history remain.

[PR #307](https://github.com/BeiqiD/sample-fabrication-workflow/pull/307) merged
qualified `3522ef58` as `48be3389`. Its four own Verify/Project Map push/PR
workflows, dedicated fresh-target push run and all15 contexts passed. The two
same-head original local target cases retain their own Native/first-close proof.
Post-merge `48be3389` Verify/Map/all15 contexts and the registered Cloudflare
check reached success; hosted original stdout was unavailable, so no hosted test
count or fresh target Native pass is inferred from that metadata.

Private local consumer `5849db5c` passed three original fault cases and one
held-R2 V5→online fresh inert Node target case with original process/provider/
Native closure. F4 is actual existing administrator revocation; F6 replaces the
planned generation/token/checkpoint through original HTTP while ACK is held.
That original F5 checks target database inode replacement only. The additional
required artifact-binding F5 case replaces an actually opened private provider
root, retains original archive file inodes/full hashes, and checks paused durable
archive dependency, cleanup409 and no fallback across positive close/restart;
its new120s case is SOURCE/UNRUN until Root executes it on the adopted head.

The R2 input remains the original producer `62ac1d54` archive and closed capture/
Node-restore/D1 receipts. It is neither rebuilt nor retagged as this consumer's
current producer. Whole validated V5 hold owner and truthful Cloudflare observed
ledger are retained. Exact business typed cells/rowids and protected history are
checked; fresh local bindings/executors stay absent/off. A different source
window rejects planned recovery and requires explicit historical acknowledgment.
The report prepares an inert target; it does not activate or cut over an app.
These retained local inputs do not create a hosted CI qualification count.

This new bounded candidate still needs fresh complete types/distribution, its
exact original local Native cases and all four own Verify/Map workflows before a
PR/merge claim. Historical failures and passes remain attached to their heads.
The offline repair retains the exact current restorer `8ac2eba1` and matching
immutable manifest pin. A separate new120s case invokes the actual current
compiled CLI on the same unchanged held-R2 input, checks exact typed rows/rowids,
all promised payload bytes, protected/local recovery history, inactive controls
and genuine original CLI/archive/Native first-close proof. Its independent
read-only Native observer records durable main hash/inode and new reader WAL/SHM
truthfully; no writer sentinel or alternate constructor is fabricated. This
new offline consumer case remains SOURCE/UNRUN until Root runs the adopted head;
the original producer's offline proof remains separately scoped.

The remaining goal includes original public Worker V5 qualification and headed
history support, real same-app File/Package/Recovery cadence plus nonzero cursor
restart and maintenance writer drain, then frontend product closure. Their
private Source/review/runtime receipts remain separate; this checkpoint does
not declare them complete or promise arbitrary provider parity. Main merge,
production deployment, remote migration and activation are not authorized here.

**Measured development checkpoint — 2026-10-13 13:13 UTC.**
[PR #303](https://github.com/BeiqiD/sample-fabrication-workflow/pull/303) merged
qualified `03ed386b` into development at `ba1c92da`. Its dedicated original
process case, four own Verify/Map workflows and all15 contexts passed. The case
observed three real120-second Package slots, graceful restart, exact export bytes
and cancellation/hold release; it does not establish Recovery cadence or F3.

P1/P2 now have a genuine local pass at `a0e002c3`: two original native R2/Node
HTTP cases, each with the complete15-File graph, exact payloads/relations and
fresh identities. Both original first closes and read-only whole checks of the
actual closed D1 files passed. Dedicated/current development CI for this slice
is still being prepared; historical sources keep their recorded failures.

[Draft #304](https://github.com/BeiqiD/sample-fabrication-workflow/pull/304)
source `1aec62f9` passed dedicated run38402334096: full types, original parser3,
Recovery configuration8, four compiled help entries and one nonempty genuine
source-fence/unknown-publication/reconciliation/CLI-restart/public-reupload case.
Its own complete Verify runs remain pending. This qualifies the Recovery-only
source/validation slice and one Node F2 path, not target restoration, same-app
business-writer drain or automatic Recovery120-second cadence.

The formal V28/V5 fresh D1 constructor at `6243c2d0` passed two original native
cases using genuine zero-File and nonempty LOCAL Node archives, exact inert typed
images, explicit R2 mapping plans and closed-original-file checks. R2 payload
publication, final mapping/ready proofs, job integration and matching Worker V5
capture remain unqualified. P6/P7, remaining P8/P9 and P10–P12 completion, plus
F1/F3/F4/F5/F6, continue as separate bounded work. Main/production activation is
outside the authorized development scope. This checkpoint supersedes older
SOURCE/UNRUN statements only for the exact measured portions above.

**Current resumed interoperability and online recovery goal — 2026-10-13 UTC.**
The owner now requests completing the bounded Node/SQLite/local ↔ Worker/D1/R2
interoperability and Node online-recovery milestone before final frontend closure
and preparation of a `main` candidate. This supersedes the earlier proposal to
pause Node expansion immediately after the storage frontend slice. Ordinary
reviewed development integration remains authorized. Production `main` merge,
production deployment, production database changes and real production file
movement are not authorized by this development goal.

[PR #301](https://github.com/BeiqiD/sample-fabrication-workflow/pull/301) merged at
`a9c33725b6622acfad05cc818f886e2775c7e7bb`, preserving qualified `b37c307c`
tree `8d19f4ff0519082764d323550322e6452abc1807`. Its four own Verify/Map runs
and all 15 contexts passed. Its dedicated
[run 38383242264](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38383242264)
passed actual full types and the original three Node Package HTTP cases:
disabled opt-in, real session/CSRF admission, and nonempty 15-File local
copy/publication/export/download with an independently invoked dispatcher.
[PR #302](https://github.com/BeiqiD/sample-fabrication-workflow/pull/302) merged at
`4776095f4351c2d108f485600bd43933d7dc69c6`, preserving qualified `4c92c14d`
tree `aa07802520a98851713f94199dfb216e55913c06`; its four own Verify/Map runs
and all 15 contexts passed. It corrects active storage-role descriptions so Project attachments are
accurately listed under originals, while preserving legacy and frozen V2 wording. Both actual
post-merge CI scopes remain **PENDING** at this checkpoint.

The #301 pass does not establish cross-runtime Package transfer, elapsed
120-second cadence or Node online Recovery. The existing #300 genuine native
R2→Node V26/V3 backup pair retains its original 25-case pipeline PASS: one
nonempty R2 HTTP upload, original scheduled backup, verified R2 archive and exact
fresh inert Node restore. The earlier nonempty Node V28/V5 offline backup/restore
remains a separate qualified scope. None is retagged as a new-source or reverse
transfer pass.

**Version boundary.** The current Worker recovery catalog/target admits V24–V26
with `system-backup/1`–`3`; Node's V28/`system-backup/5` recovery is separate.
Frozen V26/V3 compatibility and formal V28/V5 interoperability require distinct
evidence. V3 rejects LOCAL payloads; a nonempty current LOCAL backup must retain V5. Completing V5 target support requires reviewed catalog/schema admission,
explicit source-profile/destination mapping and a matching Worker generation;
any required forward migration must preserve the immutable baseline and historical
readers. Do not relabel V5 as V3 or omit newer rows. This milestone concerns the
named local runtime pair; it does not promise arbitrary-provider or authenticated
deployed Cloudflare↔Docker parity.

The following finite matrix is a **SOURCE-only acceptance plan**. Every new case
below is **UNRUN** until its exact implementation/source and actual result are
recorded. Existing passes above remain prerequisites with their original scope.
Use real public Request/session/CSRF admission, original independent execution,
native D1/R2 and physical SQLite/local storage; byte/graph assertions must not
substitute direct business-row seeding for the workflow under test.

| Case | Bounded acceptance required |
| --- | --- |
| P1 R2→Node Package | Export one paired Sample+Project package with the existing complete 15-File graph from genuine R2; Node upload/preview/copy-import verifies every payload, typed relation and fresh destination identity. |
| P2 Node→R2 Package | Export that same bounded graph through Node HTTP; Worker upload/preview/copy-import preserves content and references with fresh identities and verified R2 destination bytes. |
| P3 Frozen V26/V3 compatibility | Keep the admitted historical V26/V3 reader and target exact. Reject unsupported LOCAL payloads in V3; do not strip or relabel current Node V28/V5 content to manufacture a reverse pass. Current nonempty Node→R2 backup transfer is qualified under P10/P11. |
| P4 Node online admission | Mount the explicit supported Recovery profile; absent opt-in/default execution stays disabled, current administrator/session/CSRF checks apply, accepted request retries reconcile and status reads never dispatch work. |
| P5 Node online backup | A durable nonempty backup job completes independently of the page and exposes its verified archive/report through authorized HTTP download in an exact private artifact namespace. |
| P6 Node online restore | Public upload, separate validation, preview and staged restore reach a verified fresh database/object target; canonical identities and complete payloads survive, protected capabilities remain inert and source stays usable. |
| P7 Node assisted handoff | Explicit planned handoff fences/drains source writers and rechecks the final checkpoint before binding the reviewed database/root/process together; retain the old source read-only. Historical recovery requires acknowledgement of later-change loss. |
| P8 Original cadence and restart | Observe two actual 120-second scheduled slots with the page closed, one bounded durable action per slot, fair File/Package/Recovery admission and heartbeat; restart retains the accepted incarnation/state without auto-enable or replaying paused work. |
| P9 Online controls and cleanup | Pause/resume/retry/cancel/reload operate on durable receipts; separately admitted cleanup retains unknown/inflight candidates and required source/read holds, including after restart. |
| P10 Formal V5 admission | Add the reviewed Worker V28/V5 catalog/target boundary and qualify exact source/target schema/profile conversion; reject mismatched versions instead of relabelling or discarding data. This is implementation work, not a current capability claim. |
| P11 Node V28/V5→Worker | After P10, restore one genuine nonempty current Node V5 backup into a fresh matching Worker/D1/R2 target; verify typed canonical/history/identity cells, payloads, mappings and inert protected/runtime state. |
| P12 Worker V28/V5→Node | After P10, capture the matching genuine Worker generation and restore its nonempty V5 backup into a fresh inert Node target; verify the same canonical/physical invariants. |

Six additional named controls close the changed end-to-end paths: **F1** corrupt
the final incoming payload byte and refuse publication; **F2** lose an ACK after
a committed recovery byte write and reconcile only the registered attempt without
overwrite or early cleanup; **F3** stop a Package process after verified bytes but
before graph publication and resume exactly once; **F4** revoke Recovery authority
before final publication BEGIN and refuse it; **F5** make a required mapped provider
or artifact binding unavailable and keep visible obligations without fallback;
**F6** change the planned source checkpoint and refuse handoff. These six controls
are also UNRUN for the new pair/online composition. Existing kernel fault passes
remain separate; this is not a combinatorial all-provider matrix.

Implement in small reviewed development slices: finish P1/P2 on the admitted
Package path; P3 as exact historical-version compatibility; then P4–P9 and their named fault
controls using the shared Recovery kernel/SQL repository/format code and explicit
Node artifact/target capabilities. P10–P12 form a separate formal V5 target slice.
Close exact-source complete gates and actual post-merge scopes for each slice.
Then finish the frontend against the enabled supported matrix, selected 6A6/6B
acceptance and the bounded `main` candidate. Source-only plans authorize no runtime
activation or production operation, and historical records below keep their dates,
failures, PASS counts and limits.

<!-- Current RT5 snapshot ends; historical text follows unchanged. -->

**Current local development checkpoint — 2026-10-13 UTC.** Supported local Phase5F candidate qualification and the [role/coverage baseline map](PHASE5F_LOCAL_BASELINE_COVERAGE_MAP.md) are complete. Fresh092 push/PR native20 and fresh71 whole24, including its separate nonempty case, passed at their original heads; each candidate's four own Verify/Map workflows and all15 contexts were successful at 05:03:40 UTC. [#298](https://github.com/BeiqiD/sample-fabrication-workflow/pull/298) merged at `f65001da`, preserving qualified tree `a2b645`; [#299](https://github.com/BeiqiD/sample-fabrication-workflow/pull/299) merged at `ab0339bce591abd2fed61690916c2d098de2a43d`, preserving tree `1a04056ef5cc1a6a11ea31b51648c3eeb3f50902`. These measured scopes retain the previously merged eight-Sample, exact Compare focus and250/400 functional evidence; historical SOURCE/UNRUN and failure records keep their original status.

At the 05:05:34 UTC observation, ab033 [Workers Build115138845853](https://github.com/BeiqiD/sample-fabrication-workflow/runs/115138845853) had succeeded at 05:05:30; ordinary post-merge [Map38349545551](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38349545551) passed, while [Verify38349544226](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38349544226) and all15 completion remain **PENDING** (2success/13pending). The separate merged #296 Docker17 and #297 two-File/six-case fixture passes are recorded in the baseline map. Remaining accepted local work is genuine nonempty R2→Node RT5 transfer and RT4/RT5 Node Package HTTP, independent execution and nonempty copy. Adapter a98's actual full server types failed on transitive Cloudflare dependencies; neutral extraction is in progress and remains unqualified.

Formal physical device/touch/IME, other supported engines, measured real-data performance and authenticated serving/schema/old-document handover remain independent acceptance. Restored V28 capabilities remain inert under their existing explicit admission. Whole5F, selected6A6/6B and release acceptance remain open. The dated checkpoints below are historical; their sources, failures, counts and limits are unchanged.

Dated development progress — 2026-10-13 (UTC): Cloudflare build optimization #283 is merged; the default deployment path performs configuration, one Vite bundle and upload. Complex verification stays local or in GitHub CI. Subsequent Workers builds at #284 and #285 succeeded.

FabuBlox local import #284 is merged at `784aeb5c`; its complete own/post-merge CI passed. Node V3 producer repair #285 is merged at `8d832ba7` after its four own Verify/Map workflows and all 15 checks passed. Its actual post-merge [Verify 38323940091](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38323940091), [Map 38323940004](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38323940004), all 15 contexts and Cloudflare build succeeded. Its full package build, eight distribution tests, embedded verifier and four CLI help checks retain their actual source scopes.

Explicit V28 profile [PR #286](https://github.com/BeiqiD/sample-fabrication-workflow/pull/286) merged at `356`, preserving qualified `4ef7a9d` tree `1e454`; its four own Verify/Map workflows and all 15 contexts passed. Its fresh package, three parser cases and four genuine programmatic runtime-startup cases passed in [run 38323352244](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38323352244). Actual post-merge [Verify 38326376427](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38326376427), [Map 38326376350](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38326376350) and all 15 contexts succeeded; the default entry remains V26.

**Merged roadmap status checkpoint:** [PR #287](https://github.com/BeiqiD/sample-fabrication-workflow/pull/287) merged at `493` after its own four Verify/Map workflows and all 15 contexts succeeded. Its actual post-merge Verify38327815284/Map38327815430 and all 15 contexts succeeded; the documentation merge does not complete the separate runtime, browser or release scopes.

**Merged restored Node operators — bounded dedicated pass:** [PR #289](https://github.com/BeiqiD/sample-fabrication-workflow/pull/289) at `ebc1` passed its dedicated [run 38327393720](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38327393720): actual full server type checking, three parser cases, a fresh 123-file/930-source-input Node package, embedded verification and four bundled CLI help checks. Genuine complete zero-File V5 capture and one actual bundled restore-CLI case passed across distinct source/destination installations; two reset-secret administrator/Group operator cases and the credential-revision `+2` check passed. Parent `f34` [run 38326839944](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38326839944) retains its own earlier zero-File capture/restore/operator scope. The candidate's four own Verify/Map workflows and all 15 contexts succeeded, and PR #289 merged at `86a8972588f60326aad850c63f1e0ebb08813578` with the exact `ebc1` tree. Its actual Cloudflare build115077834314 succeeded. The merge's new ordinary post-CI remains pending. Maintenance remains fenced; nonempty FileBackup, restored business activation, serving and public capture remain UNRUN. These bounded results do not establish whole Node recovery.

**Large Project browser work — original native200 pass, combined-head scope pending:** [Draft PR #288](https://github.com/BeiqiD/sample-fabrication-workflow/pull/288) source `32` passed dedicated [run 38328093696](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38328093696): two physical SQLite checks before startup, 477 real API seed requests, one genuine native200 browser case, original normal stop and four physical SQLite checks afterwards. `completeFiniteMatrix` remains `false`. Its first attempt's Python SQLite parser failure before API startup still retains API/browser UNRUN. New source `028c0ff7bf8ef4d1ab1b127b8e3a0899cd63e245` exactly combines the `32` browser source with `ebc1`; its dedicated [run 38329403623](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38329403623) separately passed the same original native200 and before/after physical checks. Its whole CI remains pending. The `32` result is not retagged onto this combined source. Historical 250/400 browser cases retain their original sources and scopes; whole5F acceptance remains open.

**RT6 — original bounded failure retained:** The original `8d` Docker attempt built its image and passed two cases before its constructor-path failure. Corrected `ce880` dedicated [run 38327278329](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38327278329) built one image, passed its first eight actual cases, then failed case 9, `genuine-native-upload-replay-and-bytes`, on `POST /api/assets` with observed HTTP 503; the remaining eight cases were UNRUN. Actual CLI/container closure was confirmed, while the original `originalBodiesClosureUnproven` marker remains preserved. The 503 root cause is undetermined. The fixed-enum diagnostic `b3e7463` ran the same 17-case matrix in [run 38329481740](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38329481740), retaining 8PASS/1FAIL/8UNRUN and identifying the original response as `node_503_file_unavailable`. This generic File error still requires a specific server-side cause; it does not establish a full pass. The original 17-case matrix and budgets remain unchanged, and RT6 is not complete.

**Maintenance control — source and narrow checks pending completion:** New six-leaf maintenance source `087` has actual Root full server type checking and three parser cases passed. Its three genuine maintenance cases remain UNRUN. Maintenance remains fenced; no serving activation or whole maintenance-lane pass is claimed.

Whole File/Job/Backup/recovery, complete 5F and conditional 6A6/6B acceptance remain open. Historical records below retain their original dates, sources, failures, counts and limits.

Status: canonical product direction and active implementation roadmap

Historical development checkpoint — 2026-10-11: [PR #270](https://github.com/BeiqiD/sample-fabrication-workflow/pull/270)
merged at `51ab2b59fea69c2e033994ab6a02b146f9ab6071`, preserving qualified
tree `ca40022eaf64147b876dfe457b55d36edcf47186`; both own Verify runs, both
Map runs and all15 contexts passed. Its Recovery Preview/control continuity
scope and the later [File preview qualification](PHASE5F_FILE_NATIVE_PREVIEW_FOCUS_QUALIFICATION.md)
remain separate: c50 app/11-mounted, one a7 build and two original23b8 native
previews subsequently passed their own complete gates before #271 merge.
Migration execution and whole5F remain separate.

Dated local 5F follow-up — 2026-10-12: [#279](https://github.com/BeiqiD/sample-fabrication-workflow/pull/279) merged at `88ed9885`, preserving qualified tree `69a07a4a`; its four own Verify/Map workflows and two post-merge workflows/all15 checks passed. Its affected59, one actual2d07 CF build and three1280/light c316 cases retain their original scopes, including File originalTEN9PASS1FAIL/native1PASS plus separate corrected offline1PASS. The [complementary390/dark qualification](PHASE5F_REFRESH_START_MOBILE_COMPLEMENTARY_QUALIFICATION.md) now records three additional native passes on c3c102, each originalTEN10PASS, with exact2d07 product/build inputs and no repeated compiler, mounted or build. Package Refresh, File Start202 and Package Start202 preserve current native focus, complete original response bytes, width390 and exact isolated histories. This new QA/evidence public head still requires its own CI. Whole5F, genuine large-Project native controls, physical input/other engines and provider/deployed acceptance remain separate.

Historical development integration: PR #259 merged at
`ed499a9de5e520871f1484d9357e89d34f16df14`, preserving final `f02dd9a` tree
`58715671e28382540e308bbe555162129ba70608`. All four own Verify/Map runs and
15 contexts passed. Post-merge Verify38095570398 and Map38095570259 passed:
native357, source416 files/3876 cases, mounted105 files/999 cases and NodeHTTP20.
The separate Workers build failed; these checks do not establish serving/schema.
PR #260 closed as superseded, retaining its independent qualification and failures.
Historical development integration: PR #261 merged at
`1be6642406ae44f62c1b0bdb56e9e2877e6ed081` after its exact `ff29b113` own
Verify push/PR, Map push/PR and all15 contexts passed. Source416/3877,
mounted105/1002 and native/HTTP controls passed; [original CI and merge receipts](qualification/phase5f-focus-pr261-complete-ci/README.md) preserve the counts.
Its post-merge Verify38100508911, Map38100508960 and all15 contexts passed.
The separate [native focus2 and enabled
Storage read/admin4/JWT6 qualification](PHASE_5F_NATIVE_FOCUS_AND_ENABLED_ADMIN_QUALIFICATION.md)
retains historical36/current63d sources and original95 causal build evidence.

Historical development integration: [PR #262](https://github.com/BeiqiD/sample-fabrication-workflow/pull/262)
merged at `591bee968e2fc06a3666f8ed4774fd698bbf3c4b` on 2026-10-11
01:40:10 UTC, preserving qualified tree `9de0f69ebe091cac9b443965ed47589965901133`.
Its own Verify push/PR, Map push/PR and all15 contexts passed before the ordinary
squash merge (native357, source416/3877, mounted105/1002, NodeHTTP20).
The [merge receipt](PR262_OWN_CI_AND_MERGE_RECEIPT.json) records those exact scopes.
Post-merge Verify38102602822, Map38102602889 and all15 contexts passed;
[original log counts and receipt hashes](PR262_POSTMERGE_COMPLETE_CI_RECEIPT.json)
retain native357, source416/3877, mounted105/1002 and NodeHTTP20. The separate
Workers Build failure on #261 does not establish the current serving version or
schema. The bounded Storage draft-write/revision/layout qualification described
below passed separately; the next Node/File/jobs slices remain unfinished.


Historical development integration: [PR #265](https://github.com/BeiqiD/sample-fabrication-workflow/pull/265)
merged at `dd1aa12711860faecf7f2c67a92935535c080c8f` on 2026-10-11.
Both own Verify runs, both own Map runs and all15 contexts passed; the ordinary
squash merge preserves exact qualified tree `d1e234360013ee74213b2f896a4a911c12cff51f`.
PR #263's two original Storage draft cases retain their genuine lost-reply,
stale-revision, keyboard focus and390 layout qualification. Its separate
post-merge Map38109722374, Verify38109722299 and all15 contexts subsequently
passed (raw receipt3372a2cc). The later
[Package preview focus qualification](PHASE5F_PACKAGE_FOCUS_TWO_QUALIFICATION.md)
passed all15 bounded local stages at sourceffff/QAconsumer638, retaining both
original failures. Its final own-head complete CI now passed before #265 merge;
post-merge CI is a separate scope. PR #264 is being reconciled onto this current
integration with the independently reviewed Comment creation-order repair,
whose original15 plus new2 controls passed17 at6d4. Original756 PR Verify's
concurrent-input failure remains retained. Recovery presentation and
Node/File/jobs development continue; no deployed/provider claim follows.

Historical development integration: [PR #266](https://github.com/BeiqiD/sample-fabrication-workflow/pull/266)
merged at `3104c7c1f68b8851afac024e93d4f8b7a0038b0f`, preserving qualified
tree `f6062e1f99e6435e0265f2da754181439e1551d0`. Its separate post-merge
Verify38119574382, Map38119574440 and all15 contexts passed.
The separately qualified [Recovery metadata controls](PHASE5F_RECOVERY_METADATA_CONTROLS_QUALIFICATION.md)
passed two genuine desktop/mobile cases at historical producer f228 and QA
consumer21bb. Preview focus passed. The new [current control focus qualification](PHASE5F_RECOVERY_CONTROL_FOCUS_QUALIFICATION.md)
subsequently passed original22 mounted, one fresh current85 build and both genuine
keyboard/layout cases; its selective development adoption subsequently passed own complete CI and merged in #270. Original builds and failures retain
their own source scopes. Historical development integration: [PR #267](https://github.com/BeiqiD/sample-fabrication-workflow/pull/267)
merged at `88b65b17305ee094c25349fbfb6d1e08e5182188`, preserving qualified
tree `db28547598df7b10b07000dbd101edf4241d17ca`. Both own Verify runs, both
own Map runs and all15 contexts passed before the ordinary squash merge.
Its separate post-merge Verify38131526459, Map38131526464 and all 15 contexts
passed; [original post-merge records](qualification/pr267-postmerge-complete-ci/receipt.json)
retain the exact merge head.

Historical development integration: [PR #268](https://github.com/BeiqiD/sample-fabrication-workflow/pull/268)
merged at `b1975d22c9397bde82320209ae8c6f7b572f404e`, preserving the independently
reviewed `5ca6ada` tree `1a0e7e6cd5c9d02def64dea46c46174ef2d92461`. Its two
own Verify runs, two Map runs and all 15 contexts passed before ordinary merge.
This adopts the exact Recovery QA helper and qualified/historical evidence;
the original native product and build scopes remain on their recorded f228 head.
The separate post-merge Verify38134192377, Map38134192341 and all15 contexts
passed; [original records](qualification/pr268-postmerge-complete-ci/receipt.json)
retain the exact merge head.

The [Node HTTP stream lifetime integration](NODE_HTTP_STREAM_LIFETIME_QUALIFICATION.md)
merged through [PR #269](https://github.com/BeiqiD/sample-fabrication-workflow/pull/269)
at `627d22291af92cdeec70bb0a0c19907daf5e1bd9`, preserving qualified tree
`34373b94385227198270ed52f9937207594d2f3d`. Both own Verify/Map pairs and all15
contexts passed; post-merge Verify38137155449, Map38137155460 and all15 contexts
passed separately. This adopts the exact qualified boundary, HTTP18/lifetime10 controls and existing
static2 command. Original native30 passed with its recorder-format failure
preserved; the current affected ServerTS compiler passed. These exact scopes and
compact [CI/merge receipts](qualification/phase5f-file-current-a7-23b8-preview-two-2026-10-11/manifest.json) remain distinct. Node application/File/jobs composition, Docker
and resource-permission work continue through their separate gates.

Historical #258 integration merged at
`e10849614afbb4807c86b3f0fc2fc357ba70ceda`, preserving its own-four-gate-qualified
`318` tree `d5f48defbb7e3a0c23e912017e8dee9c76eb00bb` exactly. Its current V26
checkpoint retains the presence-probe/query-budget and current Reference fixes.
Its post-merge Verify/Map and all15 contexts passed (source409 files/3843 cases,
mounted103 files/985 cases); conditional failure-cleanup skipped, no verification
leaf skipped. These checks do not establish deployed serving/schema. Prior #257 merged at `913364e`, preserving
qualified `9592d9c`; its own Verify/Map pairs and all15 contexts passed
(native356, source404 files/3784 cases, mounted103 files/985 cases).
PR #256 merged the paired current checkpoint at `5f36748`; both own complete
Verify/Map pairs and all15 contexts passed, and its post-merge Verify/Map passed
(source396 files/3727 cases, mounted102 files/980 cases).

Last reviewed: 2026-10-11 after development merge #262, successful #261 post-merge checks, bounded LocalFile host qualification and the separately qualified f88 Storage layout/draft scopes.
PR #253 (`fbeb4217`) preserves the portable factory/HTTP/SQL/crypto/disk
foundation; #255 (`b6b2d9a`) integrates the separately qualified identity,
installer, configuration and profile services. Their complete gates passed.
Historical failed, cancelled and skipped checks remain retained; they are not
reclassified as passes. The current Node application, local File/jobs,
Docker distribution and resource authorization remain incomplete.

Merged #258 retains the V26 checkpoint/export query-budget correction with
its original assertions intact. Historical draft #259 retained six actual directory and
lost-ACK browser cases. Its initial complete gates failed shared source ownership
after native356, with14 skipped leaves. At canonical-path repair head `781ebb6`,
PR Verify passed native356/shared verification, then failed one source fixture:
3786 passed/1 failed, with13 downstream leaves skipped. The fixture used two
clock reads for fields required to match. The one-timestamp repair passed the
original six stream/migration cases at combined source `98d81a1`; the replacement
final `f02dd9a` complete gates subsequently passed before the ordinary merge.
The separate [Templates qualification](PHASE_5F_TEMPLATE_PAGINATION_QUALIFICATION.md)
passed four cases with true20+1/25+1 default pages and actual shutdown/physical
proof at `3c69d4d`; it does not replace final-head CI or a fresh combined browser
run. Execution source `4928ce9` separately passed four strict checks, seven
legacy route cases and twelve genuine current24 Worker cases with actual owned
closure; its [raw evidence](qualification/portable-execution-current24-worker/README.md)
is retained separately from the older current23 native18/Worker12 results.
The reviewed combined #259 candidate includes that Step-confirmation,
Run trash/restore and Metrology metadata mutation service extraction alongside
the UI changes. It preserves current V26 and original revision/CAS/accepted-write
semantics. The [combined local qualification](qualification/phase5f-ui-execution-current-v26/README.md)
completed shared ownership, one owned strict, original6/mounted37/source38 and
a separate fresh build on exact `98d81a1`. The first wrapper failure remains
recorded; genuine exited-kernel/FD-permission reconciliation carries the five
actual command passes without rerun. The exact #259 final-head complete gates passed and it merged at `ed499a9`;
#260 closed as superseded, retaining its independent qualification and failures.

Earlier #250/#251/#252/#254 integration and browser evidence remains dated in
[the autonomous goal](ROADMAP_AUTONOMOUS_DEVELOPMENT_GOAL.md),
[final follow-up checks](PHASE_5F_FINAL_FOLLOWUP_CHECKS.md) and the individual
acceptance records. The #252 post-merge default-deadline failures remain
historical despite its successful separate rerun. Anonymous development routes
returned Access302; serving version/schema, genuine authenticated readiness,
real providers and physical-device acceptance remain separate external gates.

The owner authorizes autonomous development, self-review and merges into the
development/test integration branch, including its existing Workers build path.
The [active development goal](ROADMAP_AUTONOMOUS_DEVELOPMENT_GOAL.md) and
[forward integration runbook](V3_DEVELOPMENT_INTEGRATION_RUNBOOK.md) govern this
work. Production `main`, real-provider admission and assisted recovery retain
their separate scope and qualification gates.

## Current checkpoint

Separate **implemented**, **locally qualified**, **remote CI passed**,
**integrated**, and **deployed / real-provider-qualified**. Local verification
is valuable evidence but is not a remote pass or production admission.

| Area | Synchronization and evidence as of 2026-10-11 | Remaining boundary |
| --- | --- | --- |
| Integration and deployment | Planning #250 and implementations through #271 are merged into development/test; #260 closed as superseded. #271 own Verify/Map pairs and all15 contexts passed before ordinary merge; #270 post-merge gates passed separately. | Actual serving/schema and legitimate remote Access readiness remain open. Production main remains outside the development goal. |
| FP1 | File authority was activated on the historical deployment; new `internal` and `originals` roles use R2. The [2026-10-01 acceptance](./FP1_R2_ROLE_DEFAULTS.md#live-acceptance--2026-10-01) passed 6 MiB HTTP writes and 15/15 V19 restore bytes. | Historical accepted locations and missing-provider outcomes remain explicit. |
| FP2 | **Implemented, CI-qualified and integrated** through #251: native File R2/S3 byte access, verified publication and lifecycle, configured candidate activation, independent role defaults and frozen accepted destinations; `0018` / V21. [FP2/FP3 record](https://github.com/BeiqiD/sample-fabrication-workflow/blob/2060c745376862a379e8c952ee87c05d49982e02/docs/FP3_LOCAL_DEVELOPMENT_ACCEPTANCE.md). | Real AWS account/profile and deployed administration/provider/runtime acceptance. Fixture tests do not establish real-provider qualification. |
| FP3 | **Implemented, CI-qualified and integrated**: persisted bounded migration jobs, isolated execution, pause/resume/cancel/retry, verified cutover, read holds and explicit cleanup; `0019` / V22. | Deployed runner limits/invocation, provider interruption and actual deployed nonempty recovery rehearsal. |
| FP4 | **Implemented, CI-qualified and integrated**: paired **Sample and Project** package export, matching website **fresh-copy** import, separate readable reports, `0020` / V23. [FP4 record](https://github.com/BeiqiD/sample-fabrication-workflow/blob/2060c745376862a379e8c952ee87c05d49982e02/docs/FP4_RESEARCH_PACKAGES.md). | Deployed/provider and targeted manual acceptance; maintain bounded packages, complete dependencies and original-vs-copy identity. |
| FP5 | **Implemented, CI-qualified and integrated**: privileged full backup, identity-preserving fresh-target recovery, protected configuration, legacy archive conversion and assisted handoff; `0021`–`0022` / V24. [FP5 goal](https://github.com/BeiqiD/sample-fabrication-workflow/blob/2060c745376862a379e8c952ee87c05d49982e02/docs/FP5_DEVELOPMENT_GOAL.md). | Real target provisioning, provider-specific and deployed handoff evidence; restored execution remains disabled pending explicit local admission. |
| Frontend | C4/5D/5E and bounded 5F slices are integrated through #270. Native Metrology focus2, Storage read/admin4+JWT6, f88/actual2 draft-write and genuine Package previews retain their separate qualification. Recovery control continuity passed current22/build/native2 and its own integration CI before #270 merge. Current File preview passed c50 app/11-mounted, one a7 build and both genuine23b8 keyboard/layout cases, preserving all original failures. | 5F remains in progress. Exact current File adoption passed own-head Verify/Map pairs and all15 checks and is merged in #271. Desktop File/Package saved-job continuity is integrated in #274 and File390/dark in #275. Package390/dark is integrated in #277 with complete own-head and post-merge CI. Storage Settings Refresh is integrated in #278. Package Refresh and both initial Start202 focus cases are integrated in #279 with complete own-head/post-merge CI. Three complementary390/dark cases now pass at the same2d07 producer/c3c102 QA, each originalTEN10PASS; this additive QA/evidence adoption requires its own CI. The desktop File original final-carrier failure and separate corrected offline PASS remain distinct. Physical input/IME, other engines and provider/deployed acceptance remain separate. |
| CI | #269/#270 own and post-merge Verify/Map gates passed; #271 own Verify/Map pairs and all15 contexts passed before ordinary merge. Earlier observed failures and skipped leaves remain retained with original source scopes. | Require exact own-head complete checks before each ordinary integration merge, including the new File candidate. Workers build and actual serving/schema retain separate evidence. |
| Node/File/jobs | Current selected Node/local File/runtime composition passed one server strict check and all fresh same-head native25: configured application8, unmounted Job HTTP11 and explicit runtime6. Exact writer continuation, original waits/reaps and empty process groups are preserved in the [current integration record](CURRENT_NODE_FILE_JOB_RUNTIME_SOURCE_ADOPTION.md). | Own integration CI, same-application active Job dispatch/recovery, further File-dependent methods, complete resource authorization and supported whole-app recovery remain open. |
| Docker and group permissions | Restricted runtime packaging and inactive group/resource contracts have separate bounded evidence. Explicit V28 enrollment/activation and V5 LocalFile backup candidates are saved source only. | Actual current-image/container qualification, complete resource permissions and genuine same-image nonempty LocalFile backup/restore remain unfinished. |
| Integration defect repairs | [FP3 actor admission](FP3_JOB_AUTHORIZATION_ACCEPTANCE.md), [FP5 recovery bootstrap](FP5_RECOVERY_BOOTSTRAP_ACCEPTANCE.md) and [explicit route recovery](PHASE_6_ROUTE_RECOVERY_ACCEPTANCE.md) are included in the qualified, merged tree. | Actual development rollout, provider and operational acceptance remain separate. No real provider was activated. |
| Stabilization | 6A1–6A5 selected ownership/S2 work is historical; #251 combined-tree review and complete local/default remote gates passed. | Remaining 6A6 serving/schema/device and enabled-scope 6B provider/operational release verification stay open. |
| Legacy Drafts | #199/#200 are inactive alternatives to the chosen S2 route. | Review closure as maintenance, not as new migrations or a release prerequisite. |

The [f88 candidate wrapping record](PHASE5F_STORAGE_CANDIDATE_WRAP_QUALIFICATION.md)
retains the fresh strict/24-mounted/build and one390 read-only pass. The later
[original two Storage draft record](PHASE5F_STORAGE_TWO_AFTER_WRAP_QUALIFICATION.md)
reused that exact qualified build and reran both original browser cases on a new
isolated24/84 fixture. The new window did not rerun strict, mounted or build
checks. Lost accepted create replies were reconciled by explicit read Refresh;
the original stale revision returned409 without replay. Both1280 and390 layouts
passed, with three accepted revisions and four uniquely correlated released
HTTP permits. The103 requests comprise84 fixture,15 browser and4 auxiliary
requests; JWKS/readiness/assets remain separate. Earlier failures and original
raw evidence remain unchanged. This closes these bounded Storage checks, not
whole5F, operational storage/provider acceptance or complete Node/File/jobs.

**Qualified development integration at `af8f374` / `aa497d9`.**
The full local default `npm run verify:ci` passed all 12 leaves, including
contracts, fresh/populated migrations, Worker checks, build and bundle checks.
[Push Verify 38054290373](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38054290373),
[PR Verify 38054322488](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38054322488),
[push Map 38054290357](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38054290357)
and [PR Map 38054322490](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/38054322490)
all succeeded on exact source `af8f374`. The observed #251 merge has the same
tree; its post-merge Verify/Map checks and all 15 contexts subsequently passed.
Workers Build `114224522096` succeeded, without establishing actual serving
traffic or D1 migration receipts. Browser evidence qualifies the isolated built-Worker
fixture, including real start/plan confirmations and explicit chunk-error
recovery; it does not qualify live providers or physical input. Later #252
implements owner-scoped Processing refresh and the search label. Its `ee171339` adopted matrix passed 20 cases after 84 real seed
requests. Actual cost phases passed **8, 0, 1, 8, 7, 8** Sample reads: one Save
now returns **1 GET / 3,329 bytes**, against **8 GETs / 26,170 bytes** before.
Twelve additional Project scenario IDs qualified across attempt 2 (**11 passed,
1 harness failure**) and one selected 1181 case (**1 passed, 0 UI writes**),
including dirty state, held ACK, lost ACK and exact retry; original Projects
remained unchanged. Awaited disposal exited 0; four physical SQLite checks,
FK checks, original-state byte preservation and exact PNG bytes passed.
A fresh `c06cb71` / tree `2466e718` fixture subsequently passed the full
20-case matrix and both named Metrology pending-flow cases, including computed
textbox names. Awaited stop, four SQLite/FK checks, unchanged original bytes
and exact PNG proof passed again. These checks do not claim current final-head
full remote qualification.

**Historical next-slice characterization before 6c4 qualification.** Initial Project GET recovery has
an explicit Retry gap: the bounded mounted characterization was **5 red /
1 pass**, with **6 green** for the candidate fix. Known three-owner group refresh
has a private **29-test/type** candidate for **8 → 3** reads; it has no actual
new production-artifact write qualification yet. Keep these separate from #252
and preserve accepted-operation identity, uncertain ACK and retained grid state.

**Historical qualified default remote CI at `3c1baf5`.** Implementation checkpoint
`3c1baf5fdb21994c0510754eb20919db8189a91a` adds
[acknowledged job-control/read-ownership repair](https://github.com/BeiqiD/sample-fabrication-workflow/commit/3c1baf5fdb21994c0510754eb20919db8189a91a)
to the preceding
[helpful research read-error repair](https://github.com/BeiqiD/sample-fabrication-workflow/commit/051276300a34a1fce4b0afaa901cd0c38559e6b4)
and [saved-intent receipt-ownership repair](https://github.com/BeiqiD/sample-fabrication-workflow/commit/b7c624637b61a087c415b31e4c67a355867a9a69).
Successful job-control acknowledgements now invalidate older background reads
in Research Packages and System Recovery; an old paused GET cannot restore
Paused/Resume after an acknowledged Cancel. Research control completions also
retain the current denied/read-owner guard. The final five-file focused run
passed **88 tests** in 5.36 seconds. The final-head complete mounted suite then
passed **93 files / 877 tests** in 137.10 seconds; the local `tsc -b`/Vite build
also passed. Read-only development-data comparison retained exact schema, typed
cells and physical rowids, with SQLite quick-check OK and zero foreign-key
violations.
[Map performance run 37984549655](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37984549655)
passed; [Verify run 37984549600](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37984549600)
completed successfully on this exact code commit. All **12 canonical leaf
checks** and **15 status contexts** succeeded under the default CI configuration.
Local mounted/build results retain their separate scope; the complete local
canonical gate was unqualified at that checkpoint. These client repairs do not change
backend/API/provider protocols.

This qualification applies to `3c1baf5`, not automatically to later development
tips, including documentation-only commits, or to an accepted merged code/docs
tree. The later `af8f374` tree has its own qualification above. Whole-5F, provider/device
and enabled-scope release acceptance remain open.
The later documentation-only development tip `4b2c660` preserves that code and
records the [bounded initial 5F acceptance](https://github.com/BeiqiD/sample-fabrication-workflow/blob/4b2c660267b794d09798f961efe8d11ba6e1df86/docs/PHASE_5F_INITIAL_ACCEPTANCE.md)
and [queued Metrology slice](https://github.com/BeiqiD/sample-fabrication-workflow/blob/4b2c660267b794d09798f961efe8d11ba6e1df86/docs/PHASE_5F_METROLOGY_GOAL.md).
Its exact-head CI must be checked separately; it does not inherit the `3c1baf5` qualification.

**Historical local leaves at `b7c6246`.** Forty-seven focused repair cases and a
separate combined three-file/56-case run passed locally; those runs overlap. On
that head, the complete mounted suite passed **92 files / 863 tests** in 142.16
seconds, and a two-CPU `tsc -b`/Vite rebuild passed. Those results do not qualify
the changed `3c1baf5` tree. Prior
[Verify run 37983032975](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37983032975)
was still running at this checkpoint;
[Map performance run 37983032962](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37983032962)
passed. The earlier local complete-gate run was deliberately interrupted and
remains unqualified.

The preceding [Verify run 37979239529](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37979239529)
on `20176fc51d77301c58706d8ae0ff7d87ca6a8422` passed its source context but
failed mounted checks on the immutable-media/helpful-GET conflict. Its
[Map performance run 37979239617](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37979239617)
passed in 30 seconds. Earlier `4479295` Verify
[run 37976554667](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37976554667)
was cancelled at the 20-minute job budget, without a specific test failure
annotation. The 40-minute job budget introduced at `20176fc5` is retained; the
default Vitest deadline remains **5,000 ms**, with existing case-specific limits
unchanged. A larger whole-job budget is not itself a passing result.

The historical documentation-only PR #250 checks qualified its planning heads,
not the separate implementation. PR #250 is now merged at `541eedb`; the exact
merged documentation head's Verify, Map and Workers checks succeeded. The owner
also explicitly authorized the development branch's automatic build/deploy path.
That authorization resolved the earlier merge-boundary question; source
integration is now observed through #251, while serving version, schema and
provider acceptance remain distinct.

**Historical initial 5F checkpoint at `20176fc5`, not full 5F acceptance.**
[The initial 5F goal](https://github.com/BeiqiD/sample-fabrication-workflow/blob/20176fc51d77301c58706d8ae0ff7d87ca6a8422/docs/PHASE_5F_DEVELOPMENT_GOAL.md) records
21 passing Settings/data mounted tests, 57 passing preview/Process/Timeline/modal
tests, six passing positive/blocked **mocked** confirmation cases and a passing
local build. All 12 post-repair narrow-grid layout cases passed. Eight actual
local browser cases passed: four start-preview responses (200) with
`canConfirm: false`, and four historical plan-preview rejections (404). The fixture
has no plan revision; these cases do not qualify a successful real plan preview
or a real mutation. At that historical checkpoint, complete-gate and real
confirmation acceptance were open; the later `af8f374` gate and integrated
browser evidence qualify their own scope. Device/provider/deployed and release
acceptance remain open.

**Historical exact-head CI blocker at `2060c745`.** [Run 37918377223](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37918377223)
on `2060c745376862a379e8c952ee87c05d49982e02` finished with one source test failing:
`worker/export-v21-protocol.test.ts`, “restores original registration and exact source
rowids with no local credentials or execution”, timed out at the default **5,000 ms**.
It recorded **3,335 passed / 1 failed** source tests (351/351 native script tests
passed). Later dependent checks were skipped; their red status contexts are not
separate demonstrated product defects. The 5E local source qualification explicitly
used two workers and a **15,000 ms** test timeout, and its staged results cannot be
equated with this default-CI run. The later qualified default `af8f374` gate
preserves its own successful result without erasing this failure. A larger
timeout alone is not a performance correction.

**Historical live state, not synchronized local state.** The 2026-10-03 browser
readback reported File authority Active/execution Enabled, both roles R2, and shadow
maintenance **4 resolved / 5 current / 1 pending / 0 unfinished**. The pending
source remains unidentified; investigate read-only before any corrective operation.
The development database, after its locally qualified upgrades, is recorded in
`legacy` mode with execution **disabled**. Do not copy authority/runtime state
between these environments. Source-specific evidence remains in
[the S2 checkpoint](./CLOUDFLARE_S2_ACTIVATION_CHECKPOINT.md),
[FP1 acceptance](./FP1_R2_ROLE_DEFAULTS.md) and the linked synchronized
acceptance records. The previously owner-waived live V20 ZIP exercise remains waived
for unrelated work; significant new persistence/recovery generations need their
own appropriate qualification.

## Near-term order and first integrated release

The former “performance → implement FP2 → first FP1/FP2 release → implement FP3–FP5”
sequence described the earlier integration branch, **not** the synchronized work.
FP2–FP5, C4, 5D and 5E are no longer pending development tasks.
Maintain a separate integration/release acceptance ledger for each capability;
an unqualified feature is implemented-but-not-approved, not “not started”.

| Order | Work | Finite exit / release rule |
| --- | --- | --- |
| Complete | Review and integrate implementation and accepted planning | #250 planning and #251 implementation are merged. Preserve the reviewed migrations/recovery pairs, qualified `af8f374` receipts and identical merged `aa497d9` tree; later changes need independent checks. |
| 2 | Continue Phase **5F**, in bounded integration slices | 5F-1 common cross-page language/action ownership; 5F-2 navigation, read/retry, uncertain-write and recovery boundaries; 5F-3 representative responsive/theme/input and mixed-record acceptance. Repair observed gaps, not every old style. |
| Parallel finite lane | Measured performance and redundancy cleanup | Attribute CI fixture cost, multi-card save requests, duplicate projections, Processing refresh and archive maintenance on the synchronized head. Preserve fault/retention/security coverage. No open-ended optimization phase. |
| 3 | **6A6** stabilization exit and **6B** release validation | Qualify a merged/reviewed tree, fresh and populated migrations, exact-head complete gates, realistic browser/device cases and explicit **enabled FP2–FP5** capability boundaries. Finish real-provider/deployed/operational acceptance **before enabling** a capability. |
| Pre-merge P0 | **On-demand external-credential storage onboarding** | Bootstrap R2/LOCAL must not require any encryption seed. Deliver [first-S3-only strong installation-seed setup and Add storage](#pre-merge-storage-administration-onboarding-p0-for-315), or explicitly defer and effectively gate unqualified S3 administration. Never make an unqualified provider look enabled. |
| 4 | First integrated V3 release to `main` | Candidate scope includes implemented FP2–FP5 plus existing product. Release only capabilities whose actual enablement gates pass; others stay clearly labeled unavailable or deferred with effective server-side restrictions. Reconcile `main` ancestry and document deployment handoff. |
| Later | Node/Docker/local and small-group resource authorization | Complete application/runtime/SQLite/local volumes, real cross-deployment recovery, then membership and domain authorization. Node File job-runner tests alone are not complete self-hosting. |

The first release is **not automatically FP2–FP5 fully enabled**. Any missing
real-provider qualification, installed credential binding, deployed schedule,
device evidence or assisted recovery procedure must be documented and enforced
at the server boundary. Cloudflare resource provisioning and binding changes
remain deployment operations. Changing storage defaults selects only *newly
accepted* writes; it never moves previous File locations. FP3 provides explicit
verified migration. A fresh-copy FP4 import allocates new identities; FP5
identity-preserving recovery restores an installation into an empty qualified
target. Keep those operations visibly separate.

### Pre-merge storage administration onboarding (P0 for #315)

**Status as of 2026-10-20: implemented candidate / acceptance in progress.** The seed resolver, conditional setup UI, original-root recovery states and staged orchestration are implemented. Focused credential and mounted checks passed, together with a genuine built-Worker probe and all three desktop/mobile/legacy-keyring browser cases, including the separate upload-default step. The [installation guide](./STORAGE_ONBOARDING.md) records the fixed derivation and compatibility contract. Current-commit complete hosted gates and scoped real AWS/deployed qualification remain separate evidence; the owned synthetic S3 transport does not establish real AWS acceptance. This remains an explicit **pre-`main` integration gate for PR #315** if the first Worker release advertises administrator-added AWS S3. It authorizes no deployment, remote D1 change, provider activation or File movement. Existing FP2 candidate, encryption, authorization and receipt services remain authoritative.

**User requirement and trigger:** Built-in Cloudflare R2 is the first-use/default storage and must work **with no `STORAGE_CREDENTIAL_KEYRING`, installation seed or external credential setup**. The later Node/self-hosted default `LOCAL` file backend must likewise work without an external-credential seed. System-administrator access and read-only Storage Settings do not require the seed either. **Only when a system administrator first chooses to add a provider whose credentials must be saved by the application (AWS S3 initially)** may a one-time encryption bootstrap appear. A second or later external profile must not repeat Cloudflare setup. Extra R2 instances still require an actual operator-provisioned bucket binding and exact profile mapping; they must not be blocked on credential encryption.

**Recommended minimum design — one high-entropy installation seed, not a handwritten keyring:**

1. **Normal first use:** The application starts with bootstrap R2, ordinary File uploads and Storage Settings fully usable without any seed, keyring, encryption setup page or CLI. No global “configure encryption first” prompt. A future LOCAL default obeys the same rule.
2. **First external provider:** `Settings -> Storage -> Add storage -> AWS S3` recognizes a missing external-credential encryption root **before asking the user to enter any AWS access keys**, and presents `Set up secure credentials — required once`. Show the reason in plain language and exactly which next step will need it. Current `New candidate` / `Save draft` must not silently disappear.
3. **Generate or supply a strong seed:** A browser-native secure-context `crypto.getRandomValues` operation, triggered by the administrator, generates **32 random bytes (256-bit entropy)**, displays one canonical, versioned string, and offers **Copy seed** plus a clear recovery-backup warning. No Node.js, PowerShell, handwritten JSON, or command execution. Optionally accept a pre-generated, properly formatted **256-bit random seed** for advanced operators. **Do not use or accept an arbitrary memorable word/password/PIN as a raw seed**, nor substitute a quick SHA-256 of user text; if passphrase support is ever added, review a separately qualified, salted memory-hard KDF and its recovery risks.
4. **One deployment-owned runtime Secret:** In Cloudflare Worker deployments, present guided `Workers -> Settings -> Variables and Secrets -> Secret` instructions for a proposed `INSTALLATION_SECRET_SEED` value. The operator copies this single seed once, saves it as an **encrypted runtime Secret** (never a Build Variable, `wrangler.jsonc` plain `vars`, D1 row or ordinary browser setting), and applies configuration. A standard application Worker does **not** have authority to install its own runtime Secret: do not falsely promise zero-click Cloudflare provisioning or solicit a broad Cloudflare API token in the app. If separately qualified trusted deployment-time provisioning becomes available, it may fill this one-time requirement without changing the application credential boundary. For self-hosted installations, use an appropriate protected server secret/volume rather than Cloudflare-specific UI.
5. **Application-owned key derivation:** Once configured, the server validates the seed and derives **purpose-separated, versioned keys** using a reviewed standard such as HKDF-SHA-256 (e.g. storage-credential-encryption versus a future application-owned signing key); preserve explicit key IDs and the current authenticated AES-256-GCM credential envelope/AAD contract. The root remains exclusively in the protected runtime secret store; never return it to the server-rendered application after configuration. Stable installation-specific context, if used for derivation, must be documented and backed up because changing it would otherwise make historical ciphertext unreadable. **This is not a way to generate provider-issued AWS access keys, Cloudflare Access identity settings, Cloudflare API tokens, or arbitrary third-party credentials**: those still come from their respective providers.
6. **Recheck and continue:** After Cloudflare saves the Secret, `Refresh / Recheck` recognizes encryption readiness, allows the administrator to proceed to the S3 form, and does not make them start the workflow again. Keep provider credential entry **after** bootstrap so secret setup/reload never requires retaining plaintext credentials in browser persistence. Subsequent added/rotated S3 candidates reuse the configured seed and require no further console step.
7. **Guided provider lifecycle:** A clear form and stage indicators (saved connection, connection test, matching evidence, native registration, activation, selected upload destinations) orchestrate the **existing** accepted backend services, identifiers, revision checks, cancellation and lost-ACK reconciliation rather than inventing a new non-idempotent workflow. Each step has readable success/failure/recovery guidance and remains independently approved. **Saving/testing must not automatically activate a profile or change internal/original defaults.** Existing Files always keep their recorded physical locations; any move is an explicit, verified migration.

**Security, recovery and backward-compatibility invariants:**

- A single installation seed is a high-entropy **root secret**, not an administrator-chosen weak password. Derive each application-owned secret with clear **domain/purpose separation and key-version context**. Do not reuse raw seed bytes directly as every algorithm's key. Keep it out of Git, logs, URLs, browser/local/session storage, analytics, error telemetry, database exports and the application D1. Browser seed setup is explicit and ephemeral (copy/recovery instruction only); redact sensitive results. Avoid misleading guarantees of browser-memory erasure.
- **Do not change the existing `STORAGE_CREDENTIAL_KEYRING` format or automatically switch an established installation to the new seed.** Existing installations with the versioned keyring remain readable and usable with no new seed; preserve all recorded key IDs, old envelope ciphertext, candidate-check snapshots, backup dependencies and current R2 bindings. If both secret mechanisms are present, determine the existing authoritative key source **explicitly and safely**, report ambiguity, and never silently decrypt with a newly generated seed in place of an existing root. Migration between mechanisms needs independently reviewed re-enveloping with retained old-key/recovery support.
- Losing, replacing or rotating an existing seed cannot silently reset the installation or destroy access to encrypted credentials. If encrypted candidate/history exists and the required root is unavailable or invalid, show **Restore existing seed/key** and keep protected data intact, with no reset-on-next-candidate. Adopt versioned key IDs and an explicit future rotation/retirement policy; historical protected check snapshots and backups can require older keys even after current envelopes change.
- Preserve verified Cloudflare Access actor and `SYSTEM_ADMIN_EMAILS` policy; ordinary readers cannot initialize privileged storage changes. Keep existing CSRF/origin protection, server-side admission, immutable provider/namespace/owner claims, compare-and-swap revisions, original-request receipts, exact cleanup, actor-switch cancellation and no-implicit-default behavior. Do not weaken these controls to simplify the wizard.
- Be accurate about provider eligibility: qualified AWS commercial-partition S3 is the intended native activation path. Generic S3-compatible, WebDAV and SWITCHdrive can appear as saved candidates where supported but cannot be shown as active native write destinations without their separately qualified adapter/admission. Extra Cloudflare R2 profiles use deployment-owned `R2_PROFILE_BINDINGS`, **not** an AWS S3 candidate and **not** the encryption-seed setup. A basic R2/LOCAL user is never required to activate this optional external-credential feature.

**Finite implementation and same-head acceptance (Codex-ready):**

| Unit | Deliverable | Required acceptance |
| --- | --- | --- |
| A — conditional setup | Normal bootstrap R2 / future LOCAL never prompts for encryption. Entering first AWS S3 shows guided one-time browser `Generate seed`, `Copy seed`, Worker runtime Secret instructions, `Refresh / Recheck`, and a safe recovery state. | No seed needed for fresh R2 or ordinary Storage Settings; 32-byte CSPRNG seed only; no shell/Node; missing, malformed, unreadable, restored and already-configured roots; no seed/plaintext logs or browser persistence. |
| B — derivation and compatibility | Purpose/version-separated derived key adapter behind existing credential-envelope/keyring interface; legacy `STORAGE_CREDENTIAL_KEYRING` remains supported without involuntary migration. | Genuine encrypt/decrypt across restart and deployment-configuration reload; deterministic purpose separation; legacy snapshots/rotations and immutable check history decrypt unchanged; missing original root must fail closed with recover-existing-root UI. |
| C — S3 add wizard | `Settings -> Storage -> Add storage` offers a clear AWS S3 form and guides saved candidate, bounded read/write/delete test and cleanup, fresh evidence, registration, activation and **separate** per-role default choice. | Admin/reader Access tests, real Worker and responsive browser flows, same-request retry/receipt recovery, stale revisions, lost ACK, provider failure, aborted tests, pending cleanup, account switch and zero implicit File moves/default changes. |
| D — release and docs | Update deployment/install and Storage docs, supported-provider matrix, key-backup/recovery and later S3-add instructions without redefining existing R2 resources. | First S3 needs at most the single guided runtime-Secret addition; second S3 needs none; old keyring-based installations stay functional; no remote changes merely from documentation; exact reviewed candidate and scoped real-provider acceptance before #315 -> `main`. |

**Release rule:** Units A–D are a **before-#315-to-`main` gate only if user-addable AWS S3 is advertised in this release**. Otherwise explicitly defer that UX, keep unqualified S3 mutation/activation effectively disabled in the UI and server, and document its incompleteness; do not silently mark it complete or force R2/LOCAL users to supply a seed. The proposal does not authorize deploying or creating secrets, issuing cloud credentials, applying remote migrations, rebinding R2, turning on executors or moving production Files.

### Performance and redundancy programme

Keep the existing lazy Map bundle, memoized/culling node strategy, contextual
zoom, TIFF Worker queue and bounded native research archive engine as delivered
baseline. Measure named device/browser/network, cold/warm opens, long tasks,
React commits, network requests/bytes, save-ACK time, D1 reads/rows and peak
archive/job memory. Use fixed small, **250-node/400-edge**, **500-node/800-edge**
Projects and an eight-sample Processing workspace. Compare the same workload
before and after each change; local SQLite timings do not establish deployment
latency.

| Priority | Candidate | Exit and preservation rule |
| --- | --- | --- |
| P0 | Remote CI stability/fixture cost | Preserve the complete default local/remote qualification at `af8f374`, then measure remaining fixture cost; the default Vitest deadline stays at 5 seconds and existing case-specific limits are unchanged. Retain exact migration upgrades, corrupt-data failures, real native fixtures, test isolation and required status mapping. A larger whole-job budget alone is not a performance correction. |
| P1 | Multi-card placement save | Existing [scale acceptance](./BACKEND_RELIABILITY_ACCEPTANCE.md) records 250/500 serial placement PATCHes. Re-measure synchronized code; only if requests dominate, introduce independently reviewed bounded batch geometry preserving revision conflicts, lost ACKs, retry identities, undo and Saved state. |
| Delivered | Map/Reading repeated derivation | Shared canonical descriptors are integrated in #251; retain Reading order and stable geometry/object identities. Further changes require a new measured bottleneck. |
| Measured | Processing reload scope | [Group completion](./PHASE_5F_RETRY_GROUP_MOTION_ACCEPTANCE.md) reads three affected samples out of eight. [Step actions and comments](./NOTE_DRAFTS_20261221.md) now read one for an individual action and three for a three-sample comment. Preserve full refresh for unknown scope, retry and incomplete caches. |
| P2 | Export/version maintenance | Review repeated mechanics across frozen V19–V24 snapshot/validator generations. Extract only behaviorally identical utilities; preserve each immutable catalog/fingerprint, supported reader, exclusions and accepted receipt/hold invariants. |
| P2 | FP3–FP5 runner and archive efficiency | **Reuse** the already implemented bounded streaming and persistent job execution; profile hashing, source readback, provider latency, memory and per-step budgets. The legacy browser ZIP path may need its *own* memory ceiling; do not describe all native packages as in-memory ZIPs. |
| Conditional | Alignment, ranked reference search and FTS | Inspect traces and query plans first. New indexes/cache/FTS are not release gates without demonstrated benefit. |

Historical [#249 verification](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/37147477245)
took 17 min 31 s with source, native and mounted suites consuming most time.
That is a dated **different-code** measurement, not the synchronized benchmark.
The historical `2060c745` remote source stage passed 3,335 tests but failed one;
`4479295` later exhausted the 20-minute job budget without a specific test-failure
annotation. Record new complete-gate resource use only after exact-head qualification.

### Redundancy removal boundaries

Eliminate repeated pure projections, unnecessary reloads, equivalent helpers
and stale moving-status paragraphs. Keep one current status matrix here;
companion plans own domain contracts and dated acceptance records.

Already implemented elsewhere: native S3 File read/write/default selection,
per-purpose accepted targets, persistent migration jobs, paired Sample+Project
packages, website recovery, 5D attachment/media controls, 5E read-state and
stale-response guards, and native bounded streaming. **Do not recreate them.**

Do **not** remove final asynchronous authority/lease/retention checks,
immutable receipts, source holds, historical migrations, versioned archive
readers or frozen compatibility checks as “duplicate code”. Retire live legacy
consumers only after an explicit reader/writer/retry/GC/export/recovery
inventory and populated forward-upgrade plan. Neither source-file size nor
SQL trigger count is an optimization KPI. Retain the modular Worker and
D1/SQLite unless measurements justify a fundamental alternative.

### FP2 completion units

**Historical implementation scope now satisfied locally**, not a new
implementation queue. The synchronized `0018`/V21 generation implements
native File access, read/write, publication and lifecycle with independent
internal/original defaults; the FabuBlox per-purpose frozen target distinction
is covered in the local implementation and acceptance records. Existing accepted
operations and old File locations remain exact. The synchronized FP3 migration
does not silently move bytes on default edits.

**Integrated through #251 with full local/default remote checks. Still open:**
real AWS account and deployed provider/namespace/credential qualification,
operational activation and actual deployed nonempty recovery. Generic S3/WebDAV support needs its own
proof; qualifying an AWS fixture does not certify every S3-compatible service.
The 2026-10-03 deployment still represents **V20 / 0017**, where the native S3
File capability was **not** available on that historical version. Treat FP2 as
**development integrated and CI-qualified, operational release admission open**.

## North star

Sample Fabrication Workflow should become a **sample-centered source of truth
with a Project-centered research workspace** for small research groups.

The finished product has two deliberately different layers:

1. **Experimental source record** — Samples, Recipes, Runs, Steps, Comments,
   attachments, metrology records, structures, and timelines record what was
   planned and what actually happened.
2. **Project workspace** — a Project combines read-only references to those
   records with Project-owned Markdown and generic attachments so a researcher
   can spatially organize, explain, connect, and linearly review a body of work
   without copying or rewriting the source record.

The source layer answers:

> What happened to this physical sample, and what is the durable evidence?

The Project layer answers:

> What belongs to this research question, how do the pieces relate spatially,
> and how should another researcher read them in sequence?

Neither layer replaces the other.

## Intended final interaction

Map is the primary Project creation and organization interface. Reading is a
linear projection of the same Project-local item occurrences; it is not an
independent document or second content model.

```text
Project
├─ Map
│  ├─ reference sidebar / search
│  ├─ drag references to exact positions
│  ├─ double-click empty space to create Markdown
│  ├─ add generic attachments
│  ├─ resize and move nodes
│  └─ connect nodes with basic directed/undirected edges
├─ Reading
│  ├─ render the same occurrences in one linear order
│  ├─ edit existing Project-owned Markdown
│  ├─ edit allowed attachment metadata
│  └─ add occurrences through Add and follow immutable insertion order
└─ Inspector
   └─ detail, source hierarchy, exact navigation, and local actions
```

A user should remain in one Project, find any eligible referenceable object in
the sidebar, drag or place it onto the Map, and receive a new Project-local
occurrence only after one authoritative server operation succeeds.

The temporary `/search` page from Phase 2C2 is an integration harness and
reference browser. It is not a commitment to keep Search as a permanent primary
navigation destination. The first Project workspace replaces that destination;
`/search` may then redirect into Project discovery, remain development-only, or
be removed.

## Product boundaries

The product is not intended to become:

- a general LIMS, MES, inventory suite, or enterprise workflow platform;
- a task, approval, progress, or Project-status manager;
- a second editor for source Samples, Runs, Steps, Comments, or Recipes;
- a data-analysis notebook or simulation database;
- a fixed Project folder tree;
- a Canvas whose serialized frontend state is the database model;
- a page-layout or desktop-publishing application;
- a real-time collaborative whiteboard in the initial release;
- an autonomous LLM-operated experimental system.

Project-owned content is initially limited to Markdown and generic attachment
occurrences. All existing experimental records and source attachments remain
read-only references.

## Durable architectural invariants

All future phases preserve these rules:

1. **Source data remains authoritative.** Project stores occurrences,
   Project-owned content, placements, and local relationships; it does not copy
   external source records into editable snapshots.
2. **Identity layers remain separate.** Source/content identity,
   `reference_targets`, Project-item occurrence identity, and Map placement
   identity are not collapsed into one row or one React Flow node.
3. **Map and Reading share content.** Every committed active Project item
   occurrence has a Map placement and automatically appears in Reading by
   immutable creation sequence. SQLite constrains placement cardinality to zero
   or one; the authoritative item-creation transaction provides the stronger
   exactly-one product guarantee. Editing content once updates both projections.
4. **Repeated references are allowed.** One reference target may have several
   independent occurrences in the same Project; no Project-level uniqueness
   constraint is added.
5. **References have no local annotation override.** Interpretation is expressed
   through separate Markdown occurrences or optional edge labels.
6. **Search is a shared capability.** Project discovery, directories, and future
   pickers may use different eligibility profiles but should not grow unrelated
   matching/ranking engines.
7. **Search indexes are derived.** A future FTS5 or other index can be rebuilt
   from authoritative rows and does not own lifecycle or identity.
8. **Delete remains recoverable by default.** Permanent deletion stays disabled
   until Project reverse relations, privileged authorization, tombstones, and
   final concurrency checks exist.
9. **Export and import evolve with the model.** Preserve existing complete-export
   coverage as schemas change. A native Sample/Project package is human-readable
   and has a matching website importer in the same milestone; report export and
   privileged full backup/restore share infrastructure but have different identity
   and authorization semantics.
10. **Platform contracts stay portable.** Cloudflare is the current deployment,
    not the domain model. New code avoids unnecessary D1, R2, Access, Queue, or
    Worker coupling outside adapters and runtime boundaries.
11. **Collaboration is reserved, not implemented.** Stable IDs, monotonic
    optimistic revisions, idempotent operations, and conflict responses preserve
    a future path without introducing CRDT/OT or live presence now.
12. **All managed persistent files are portable.** Purpose determines the `internal`/`originals` write
    policy, not whether a file is migratable. Logical file identity is separate
    from physical locations and configured storage profiles. Changing defaults
    affects new writes; verified migration is explicit and preserves references.
13. **Storage does not grant access.** Domain authorization governs every file
    read, export and mutation. Storage/secret/migration/restore administration
    requires an explicit administrator boundary before write endpoints ship.
14. **LLM capability is read-only and explicit.** The assistant can summarize
    reviewed text. It has no tools for changing records. Applying a draft and
    saving it are separate user actions.

## Current position

### Completed foundation

The following prerequisites are complete on `v2/backend-foundation`:

- stable source and occurrence identities;
- recoverable source deletion and restoration;
- canonical Comment and attachment-occurrence semantics;
- shared blob reachability, GC ledger, export integrity, physical-delete
  protection, and provider-verified deduplication with integrity quarantine;
- sparse immutable reference registry;
- bounded batch resolver over nine existing target types;
- lifecycle-aware canonical Reference URLs;
- exact Step, Comment, attachment, execution-image, and metrology source focus;
- deterministic read-only reference search with portable candidate backend,
  stable ranking, lifecycle filtering, and real Worker/D1 verification;
- reusable `ReferenceSearchSurface`, stable `ReferenceTarget` selection,
  controlled request/filter state, and the temporary `/search` integration
  browser implemented in PR #130;
- normalized Project schema, bounded placement and safe-integer contracts,
  attachment/blob retention, and complete export schema version 4 implemented
  in PR #131;
- authoritative Project CRUD, normalized active and Trash snapshots,
  rollback-safe item-plus-placement creation, bounded retry idempotency,
  attachment media, and basic graph mutations implemented in PR #132;
- desktop React Flow Map kernel, normalized geometry save/undo state,
  navigation protection, and mobile occurrence projection implemented and
  squash-merged in PR #133;
- Project reference sidebar, exact Map placement, repeated occurrence handling,
  uncertain-result reconciliation, Project-local removal, and the permanent
  `pre-pr/project-reference-placement` gate completed in PR #134.

These foundation and discovery-enabling phases are closed. They should receive
correctness fixes but must not continue expanding into independent product areas.
Phase 3B3 Project-owned Markdown and generic attachment creation is complete in
squash-merged PR #135. Phase 3B4 basic Project-local edges are complete in
squash-merged PR #136. Phase 3C Reading projection is complete in squash-merged
PR #138. The bounded Project-stability work in PRs #139/#140 and the storage-
integrity/recovery track in PR #141 are also complete. Phase 3D Markdown/TeX,
mixed-media presentation, save/conflict behavior, and human-readable export are
complete in PR #143, with the shared safe renderer extended to Comment read
surfaces in PR #144. Phase 4A1 canonical Project occurrence focus is complete in
PR #145, Phase 4A2 Inspector hierarchy, provenance, type-specific detail, and
exact source navigation are complete in PR #146, and Phase 4A3 authoritative child-
reference insertion is complete in PR #147. It adds authoritative direct-child
discovery inside the Inspector while reusing the existing Project placement
transaction and retry/reconciliation state machine. Phase 4B1 Canvas
multi-selection and grouped geometry are complete in PR #148. Phase 4B2 authoritative copy/paste is complete in PR #149. Phase 4B3 alignment assistance and explicit z-order are complete in PR #150.
Phase 4C representative-scale Map performance, contextual zoom, and final v1
include/defer decisions are complete in PR #151. Attachment lifecycle Slice A,
shared ingestion Slice B, and occurrence-metadata Slice C are complete in PRs
#152/#153/#154. The bounded shared-derivative registry/resolver/export foundation
is complete in PR #155, including the client-preview trust boundary and complete
export schema v7. Trusted server-side generation remains a separately justified
follow-up. Phase 5 execution planning is complete in PR #156. Phase 5A Project
workspace shell and state hierarchy is complete in PR #157; its exact-head review
found no concrete A2 follow-up. Phase 5B1 occurrence identity language and
Phase 5B2 edge theme/mutation-state language and Phase 5B3 Project-owned editor
outcome feedback are complete in PRs #158/#159/#160; no B4 is currently required.
The materially larger Project composition gap is authorized as Phase 5C. Its C0
contract is complete in PR #161, and its C1 viewport-frame implementation is
complete in PR #162. Phase 5C2a floating panels and context-aware Canvas commands
are complete in PR #163; Phase 5C2b.1 Reference discovery and Inspector hierarchy
is complete in PR #166. C2b.2 Add/workspace controls and C2b.3 quick actions merged
in PR #168, which also incorporates the user-authorized
Markdown/math, editing, placement, reconnection and Trash recovery repairs.
C3 Reading details and responsive panels merged in PR #169. PR #170 merged the
whole-card gesture, interrupted-interaction, mathematical-reference preview and
first-activation repairs. Historical evidence remains in
[Project interaction repair acceptance](./PROJECT_UX_REPAIR_ACCEPTANCE.md),
[C3 acceptance](./PROJECT_C3_ACCEPTANCE.md), and
[card gesture acceptance](./PROJECT_CARD_GESTURE_ACCEPTANCE.md).
[C4 integration acceptance](./PROJECT_C4_ACCEPTANCE.md) is now in progress;
these merges do not complete C4 or establish a release milestone.
The completed Reference and rich-content foundations remain correctness baselines.
The newly planned FP track deliberately extends file/storage and export behavior;
it preserves the lifecycle, integrity, concurrency and ownership guarantees
already delivered, while replacing provider-specific persistence where required.
It does not mark any earlier storage feature as unimplemented.

## Active implementation roadmap

### Phase 2C2 — reusable Project discovery surface

**Status:** complete in PR #130.

**Delivered:**

- reusable browse/select search surface;
- stable target selection output;
- deterministic server-order result presentation;
- filters, retry, cancellation, empty/error/truncation states;
- temporary `/search` integration harness;
- no registration, Project write, or `Add to project` success state.

**Exit:** complete. Work moves directly to Project schema and Canvas contracts,
not additional standalone Search features.

### Phase 3A — Project core persistence

**Goal:** establish normalized Project identities, complete export, and the
single authoritative save protocol required by both Map and Reading before React
Flow or a Markdown editor is introduced.

Phase 3A is deliberately split at the schema/service boundary.

#### Phase 3A1 — schema, export, and blob-safety foundation

**Status:** implemented in PR #131.

**Scope:**

- `projects` with stable identity and recoverable deletion;
- `project_contents` for Markdown and generic attachment ownership;
- revisioned attachment caption/source URL on the content record;
- immutable intrinsic attachment locator/name/type/size metadata using existing
  blob/storage contracts;
- `project_items` as repeatable Project-local occurrences targeting content XOR
  `reference_targets`;
- immutable per-Project `created_sequence` on each item occurrence for Reading;
- zero-or-one `project_map_placements` row per item at the database layer, with
  finite bounded coordinates, dimensions, and z-index;
- `project_edges` with fixed four-side handles, endpoint marker direction, and
  optional short label;
- no uniqueness constraint on `(project_id, reference_target_id)`;
- monotonic revisions that cannot be rewound, pre-bumped, or reused;
- complete-export schema-version bump and Project table/blob coverage;
- migration, host SQLite, D1/workerd, route, and export gates;
- no Project mutation routes.

**Exit:** the schema, export snapshot, and blob graph can be deployed safely, and
every invariant that belongs in SQLite is executable before application writes
are exposed.

#### Phase 3A2 — authoritative Project persistence service

**Status:** implemented in PR #132.

**Scope:**

- Project list, create, open, rename, recoverable delete, and restore;
- one Project snapshot/read model for Map and Reading, plus an explicit
  `includeDeleted=1` Trash snapshot that keeps recoverable child rows discoverable;
- object-owned expected revisions, bounded retry idempotency through stable IDs
  and current-row operation IDs, and explicit `409` conflict behavior;
- one authoritative reference insertion operation that re-resolves, registers,
  allocates `created_sequence`, creates the occurrence, and creates its Map
  placement in one rollback-safe transaction;
- Project-owned Markdown creation and save APIs;
- Project-owned attachment creation plus caption/source-URL update APIs;
- local occurrence removal without source mutation;
- placement and basic-edge mutation APIs;
- normalized delta/save APIs and explicit-save/autosave flush boundaries;
- transaction, concurrency, route, workerd, and exact-head deployment gates.

**Not yet:** React Flow, rich Markdown editor, PDF preview, advanced Inspector,
real-time collaboration, or permanent delete.

**Phase 3A exit:** the backend can create a Project, create owned content, insert
repeated references, persist Map placements and basic edges, derive Reading from
creation sequence, save safely, reopen the Project, and export it completely.

### Phase 3B1 — Map kernel

**Status:** complete; squash-merged in PR #133.

**Goal:** deliver the primary Project interaction surface without yet combining
all creation modes.

**Scope:**

- replace the temporary Search navigation destination with Project;
- Project list/create/open shell;
- dynamically load `@xyflow/react` only for desktop Map editing;
- pan, zoom, selection, fit view, and optional lightweight MiniMap;
- lightweight Markdown, attachment, and reference node renderers;
- move and border resize with unchanged font size;
- one active editor at most;
- local draft plus explicit Save and bounded autosave state;
- persist placement at drag stop/resize end rather than per frame;
- client-session undo/redo for move/resize/selectable local commands;
- simple Inspector selection shell;
- Reading-only default on mobile.

**Exit:** complete. Existing Project item occurrences can be viewed, moved,
resized, saved, and reopened through the desktop Map without React Flow state
becoming the database.

### Phase 3B2 — reference sidebar and Map placement

**Status:** complete; squash-merged in PR #134.

**Goal:** make reference discovery and spatial placement the core Project
creation flow.

**Scope:**

- mount `ReferenceSearchSurface` in the Project sidebar/operation area;
- desktop drag result to exact Map coordinate;
- keyboard-equivalent `Place at Map center` action;
- pending ghost node and explicit known-failure/uncertain-result behavior;
- authoritative server insertion after drop, never at drag start;
- exact replay/reconciliation before an uncertain insertion may be cancelled;
- Project-local removal with exact retry identity and Map geometry freeze while
  the removal outcome is unresolved;
- hover/selected/focused `Open reference` action;
- node body selects rather than navigates;
- allow repeated occurrences of the same reference target;
- make the new occurrence appear in Reading automatically through creation sequence;
- permanent `pre-pr/project-reference-placement` CI coverage.

**Exit:** complete. A user can stay inside a Project, find any supported source
object, place it on the Map, safely reconcile response-loss cases, reopen the
Project, and remove the local occurrence without changing source data or racing
stale geometry writes.

This milestone is the first useful **Project reference-workspace alpha**.

### Phase 3B3 — Project-owned Markdown and generic attachments

**Status:** complete; squash-merged in PR #135.

**Goal:** allow the Map to create the only two Project-owned content classes.

**Scope:**

- double-click empty Map space to create and focus a local Markdown draft;
- cancel unsaved empty drafts and persist valid content;
- explicit `Add attachment` and context-menu insertion at a coordinate;
- generic file metadata and image-rich rendering;
- editable Project-owned caption and optional source URL without changing the
  immutable stored-file locator or intrinsic name/type/size metadata;
- existing source attachments continue to enter through Reference search;
- same occurrence automatically appears in Reading by creation sequence;
- no complex page layout, floating images, or embedded Reference editor nodes.

**Exit:** a Project can spatially combine read-only experimental references,
editable Markdown, images, PDFs as file cards, and other generic files.

### Phase 3B4 — basic Project-local edges

**Status:** complete; squash-merged in PR #136.

**Goal:** support Obsidian-Canvas-like relationship drawing without advanced
routing complexity.

**Scope:**

- Bezier edges only;
- top/right/bottom/left handles;
- fixed endpoints and handles after connection;
- undirected, forward, reverse, and bidirectional endpoint markers;
- optional short free-text label;
- delete/recreate to change endpoints;
- no self-loop, obstacle avoidance, control-point editing, or relation ontology;
- client-session undo/redo and save/conflict behavior for edge changes.

**Exit:** the Map expresses complex Project-local relationships using a bounded,
normalized edge model.

This milestone is the **Map-first Project workspace alpha**.

### Phase 3C — Reading projection

**Status:** complete; squash-merged in PR #138, with Markdown removal lifecycle
wiring completed in the subsequent storage-integrity maintenance slice.

**Goal:** provide a mobile-friendly and linear review/editing projection over the
same occurrences without creating a second content system.

**Scope:**

- render every active occurrence in one linear order;
- no creation controls in Reading;
- edit and recoverably remove existing Project-owned Markdown;
- edit attachment caption and optional source URL, but never retarget attachment
  bytes or intrinsic file metadata;
- references remain read-only;
- fixed deterministic insertion-order presentation;
- Map coordinates and edges remain intact;
- mobile defaults to Reading with limited editing only.

Reading initially uses immutable insertion sequence only. Phase 3A adds no
Reading-placement table, manual reorder, edge-order field, topological sort, or
cycle UX. A later dedicated design may add custom or edge-informed ordering if
real Project use demonstrates the need.

**Exit:** the complete Project can be read and lightly edited linearly without
losing or duplicating Map content.

### Phase 3D — Markdown/TeX, media, and save UX hardening

**Status:** complete in PR #143; shared Project/Comment presentation reuse completed in PR #144.

**Goal:** make owned content comfortable for real research narrative.

**Scope:**

- canonical Markdown storage with CommonMark/GFM-style behavior;
- TeX math rendering;
- lazy editor loading for only the active node/block;
- complete Reading rendering independent of Map node size;
- image preview and caption UX;
- generic file cards;
- conflict resolution and save-status UX;
- coarse Project checkpoints/version snapshots only if needed;
- human-readable export with relative attachment paths.

**Exit:** the Project supports durable mixed-media research narrative without a
mega-editor or page-layout system.

This milestone is the **Project MVP**.

### Phase 4 — complete the v1 functional shape

**Goal:** finish the interaction-shaping features that would otherwise force major
page or component restructuring after visual refinement begins.

Phase 4 is deliberately about **functional completeness**, not final visual polish.
Candidate features do not automatically become release blockers: only capabilities
that real use shows are necessary for the v1 interaction model must land before the
feature freeze.

#### Phase 4A — Inspector and navigation completeness

**Status:** complete through PR #147; Phase 4A1, Phase 4A2, and Phase 4A3 are complete.

**Scope:**

- deeper Inspector with clear source hierarchy and Project-local context;
- Project/item canonical destinations and exact focus/navigation;
- child-reference insertion through the existing authoritative reference path;
- fuller Inspector/modal media preview where it materially improves research use;
- PDF first-page thumbnail if it proves useful for routine inspection;
- webpage screenshot capture only after a security review; no live iframe contract.

**Exit:** inspection and navigation no longer require a later structural redesign of
the Project workspace.

#### Phase 4B — Canvas productivity

**Status:** complete in PRs #148–#150. Phase 4B1 delivered multi-selection and grouped geometry, Phase 4B2 delivered authoritative copy/paste, and Phase 4B3 delivered transient alignment assistance plus explicit z-order without changing the normalized persistence model.

The detailed slice boundaries and persistence constraints are recorded in
[Project Canvas productivity implementation plan](./PROJECT_CANVAS_PRODUCTIVITY_IMPLEMENTATION_PLAN.md), with the frozen Phase 4B2 authorization and retry model in
[Project Canvas authoritative copy/paste contract](./PROJECT_CANVAS_COPY_PASTE_CONTRACT.md).

**Scope:**

- multi-select;
- copy/paste;
- keyboard shortcuts;
- helper/alignment lines;
- explicit z-order controls;
- groups/frames only if real Project use demonstrates a need;
- preserve the normalized occurrence/placement/edge model and existing save
  contracts rather than introducing a frontend-owned Canvas document.

**Exit:** common spatial editing workflows are efficient enough for sustained daily
use without adding general-purpose whiteboard complexity.

#### Phase 4C — performance and final functional gaps

**Status:** complete in PR #151.

**Delivered:**

- contextual `overview`, `compact`, and `full` node/edge presentation with zoom
  hysteresis and no persistence effect;
- memoized node rendering and selection projection that preserves untouched node
  object identity;
- target/envelope-only visible-element rendering for 200–300 node / 300–500 edge
  Projects and the 500-node / 800-edge envelope;
- mounted representative-scale contracts plus a permanent
  `pre-pr/project-map-performance` gate;
- explicit v1 decisions to defer groups/frames, richer non-image previewers, custom
  Reading order, JSON Canvas integration, semantic search, and automatic layout.

The detailed performance and decision boundary is recorded in
[Project Map performance and v1 functional-shape plan](./PROJECT_MAP_PERFORMANCE_IMPLEMENTATION_PLAN.md).

**Exit:** implemented. The same Project occurrences support the intended v1 spatial,
inspection, navigation, and linear-reading workflow at representative scale.

This milestone is the **Project v1 functional shape**.

### V1 feature freeze

**Status:** complete after merged PR #152. Slices B/C and the bounded Slice D
foundation are internal post-freeze backend work and do not reopen the
interaction feature set.

After Phase 4, freeze the interaction-shaping v1 feature set before systematic
frontend refinement begins.

"Feature complete" here means that the capabilities which determine the main page
structure and interaction model are present and stable: Samples/Processing/Recipes,
Project Map, Reading, Inspector, Markdown/media, References, edges, and the selected
v1 Canvas productivity operations. It does **not** mean every future optional
capability has been implemented.

After the freeze:

- avoid adding features that require major page/component restructuring during the
  refinement pass;
- continue correctness, accessibility, performance, and release-blocking fixes;
- defer optional integrations and speculative capabilities instead of reopening the
  v1 interaction model.

The proposed FP track, after review, is a separately scoped exception for file/data-control
capabilities and Settings. It does not reopen Project Map/Reading identities or
Canvas composition. Its necessary UI ships with the capability; remaining Phase 5
work refines the integrated surfaces without reimplementing their backend.

### Phase 5 — frontend refinement

**Status:** prior Phase 5A–5C implementation through #185 is merged/deployed.
The synchronized branch now also records **bounded local C4, 5D and 5E
development completion**, without claiming device/deployed acceptance. **5F is
in progress**, with bounded implementation and follow-up research/job-control
read-ownership repairs committed and pushed.
Complete 5F qualification remains open. See the dated acceptance records;
do not restart 5D or 5E because this integration-base document predates sync.

The bounded slice order and review contract are recorded in
[frontend refinement implementation plan](./FRONTEND_REFINEMENT_IMPLEMENTATION_PLAN.md).

**Goal:** refine the complete product as one visual and interaction system after its
functional shape is stable.

Phase 5 is intentionally separate from Phase 3D. Phase 3D still owns **functional
UX** required for correctness and usability, such as editor loading, Markdown/TeX
rendering, save/conflict behavior, and media presentation. Phase 5 owns the
systematic whole-product refinement that would be wasteful while major features are
still changing.

**Scope:**

- typography and information hierarchy;
- spacing, density, surfaces, borders, shadows, and panel composition;
- final button, icon, status, and semantic-color consistency;
- hover, selected, focused, disabled, loading, empty, error, and conflict states;
- final Map-node, edge, Inspector, sidebar, dialog, and Reading visual language;
- desktop/mobile responsive consistency across realistic content sizes;
- restrained transitions and interaction feedback where they improve comprehension;
- keyboard/focus/accessibility polish;
- wording, labels, and microcopy consistency across the whole product;
- cross-page visual review so old and new UI conventions cannot coexist unnoticed.

**Current Project priority:** Phase 5C is a deliberate Project-scoped layout and
control rebuild, not a functional feature phase. The merged slices replace the
centered page-within-a-card composition with a workspace-first shell, give Map
the complete desktop workspace below Project chrome, give Reading an independent
document layout, and float References/Inspector above the Canvas without resizing
it. Desktop Map panels remain non-modal so visible Canvas drag and selection
continue; only mobile Reading-first sheets use modal behavior. The detailed boundary is recorded in the
[Project workspace layout and control contract](./PROJECT_WORKSPACE_LAYOUT_CONTRACT.md).
The implemented C2b controls make Reference discovery useful before search,
prioritize Inspector content and give mode, toolbar, panel, content, destructive
and overflow actions explicit roles. The 2026-09-11 user-authorized repair amendment
extends that slice to safe editing, placement, endpoint reconnection and recovery;
see the implementation plan for its bounded exceptions to the earlier freeze.
C3 implements Reading detail composition and modal mobile panels; its automated
and browser evidence is recorded in `PROJECT_C3_ACCEPTANCE.md`. The PR #170
follow-up is recorded in `PROJECT_CARD_GESTURE_ACCEPTANCE.md`. C4 records the
integrated Project workflow and served version, with results and remaining limits
in `PROJECT_C4_ACCEPTANCE.md`. Shortcuts and help were delivered in #175; #176 and
#183 corrected history availability and native panel key ownership. They are
implemented baseline behavior, not an unstarted work item. Subsequent refinements
cover editing resize (#180), Markdown composition (#181), the leave dialog and
Inspector disclosures (#182/#183), shared panel state and combined Markdown
double-click (#184), and equal panel widths plus Sample note source-focus layout
(#185). Desktop browser evidence is recorded per deployed version; physical OS
IME, wider device/viewport and other unverified C4 cases remain explicit. Existing
identity, source hierarchy and performance contracts continue to govern this review.

Phase 5D and Phase 5E are **locally complete on the synchronized branch**,
with remaining real-device/deployment/cross-surface acceptance. Phase 5F is
in progress and also reviews enabled FP2–FP5 Settings,
migration, export and recovery entry points. This is not authorization for a
whole-product visual rewrite or a repeat of finished keyboard/panel work.
Functional provider, upload, migration and recovery engines stay owned by FP;
Phase 5 owns presentation consistency and operator comprehension.

The historical narrow four-column Process width override discrepancy is repaired
in the integrated 5F slice: at `<=720px`, `.sample-count-4` now shares the
88/270px recipe/Sample widths with counts 1–3. Phase 5E had preserved the earlier
230/300px four-column baseline. Twelve post-repair layout cases and the later
mixed light/dark 720/721/1200 built-Worker browser cases retain their separate
receipts. Preserve this bounded correction rather than schedule it again.

**Exit:** the frozen v1 feature set reads and behaves as one coherent product rather
than a sequence of independently implemented phases.

### Phase 6 — architecture stabilization and release hardening

Backend Phase 6A precedes the remaining frontend refinement. Its late S2/6A6
acceptance remains open. FP is a separate, reviewed capability track; Phase 6B
requires the completed stabilization result, all enabled FP scope and Phase 5F's
final frontend baseline. The two gates remain distinct so early backend probes cannot
be mistaken for final release qualification.

#### Phase 6A — V3 architecture stabilization

The scope below records the delivered ownership/extraction and selected S2
baseline work. The remaining task is the 6A6 exit review and integrated
qualification of that baseline plus forward migrations, not a second extraction
or replacement baseline.

**Goal:** preserve the verified v1 behavior while establishing explicit module
ownership, a bounded Web/Worker contract surface, a final pre-release schema, and
one clean V3 migration baseline before persistent V3 activation.

**Scope:**

- characterize the current dependency, route, SQL, compatibility-field, and
  migration boundaries, including Project command/journal/snapshot ownership;
- extract remaining Sample, Execution, Process-definition, import, export, and
  asset routes from `worker/index.ts` through behavior-preserving PRs;
- separate stable contracts and pure shared algorithms without requiring a
  repository-wide monorepo conversion;
- remove only explicitly verified compatibility fields;
- build and verify `0001_v3_baseline.sql` against the expected final schema;
- distinguish disposable integration-test databases from retained-data targets,
  and verify the appropriate rebuild/recovery or upgrade path for each;
- update migration, export, deployment, backup, and recovery gates without remote
  side effects.

The bounded sequence, protected invariants, decision gates, and explicit
non-goals are defined in
[V3 architecture stabilization plan](./V3_ARCHITECTURE_STABILIZATION_PLAN.md).

**Exit:** the existing V3 implementation is modularized without a rewrite, the
approved compatibility state is removed and the S2 baseline is qualified. Final
integrated acceptance also verifies the baseline plus any reviewed FP forward
migrations from empty and populated databases; it does not replace the baseline.
Every permanent gate and required browser check must pass for the tested scope.

#### Phase 6B — release validation and operational rehearsal

**Goal:** validate the stabilized and refined v1 with realistic use before
treating it as a release candidate.

**Scope:**

- sustained testing with representative real research data and Projects;
- desktop/mobile and supported-browser regression passes;
- performance regression and large-Project checks;
- version-appropriate backup/recovery, human-readable reports, native package
  export/website import and privileged restore rehearsal for enabled FP scope;
- non-empty file cases across configured storage roles, destination verification,
  reference preservation and deletion protection; migration/job interruption is
  a 6B gate **if FP3 is enabled in that release**, not an unstarted future implementation;
- isolated migration/deployment/runbook verification;
- recovery when an old tab requests an unavailable lazy route/editor chunk after
  deployment or a temporary network failure: clear retry/refresh without reload
  loops, lost dirty drafts or discarded accepted-operation checkpoints;
- confirm ordinary bootstrap R2 (and future LOCAL defaults) work without a credential seed, while first AWS S3 credential storage triggers one-time strong installation-seed setup, and subsequent add/test/register/activate/default UX requires no Node.js, manual keyring JSON or additional Cloudflare edits; verify exact failed/unknown-op recovery and provider boundaries;
- accessibility and security review of the final interaction surface;
- release-blocking bug fixing without reopening optional feature development.

**Exit:** a release candidate is functionally stable, visually coherent,
architecturally bounded, operationally rehearsed, and suitable for longer
real-world use.

## Save, history, and collaboration direction

The initial editor uses:

```text
local draft
+ pending normalized deltas
+ explicit Save
+ bounded autosave at idle and semantic operation boundaries
```

Drag/resize do not write per frame. Reference drop and creation are high-priority
save operations. Undo/redo is client-session only.

Permanent operation history is not required. A later coarse checkpoint/version
feature may retain meaningful Project snapshots, but it is distinct from session
undo and does not promise restoration to every intermediate drag or keystroke.

Real-time collaboration is deferred. Stable IDs, optimistic revisions,
`updated_by`, idempotent operation IDs, and explicit `409` conflicts are required
now so a future collaboration project does not need to replace the data model.

## Parallel platform and quality tracks

### Portability and Docker distribution

The FP design establishes runtime-neutral file, configuration, job and package
contracts now. Its Cloudflare implementation uses D1 and the existing R2 binding
as both initial file-role defaults. External S3/WebDAV profiles are optional;
no ordinary image or original is permanently tied to R2.

The later portability milestone implements the same application on Node with
ordinary SQLite and persistent local storage, with both roles defaulting to
local storage. It covers streaming, bounded job scheduling/recovery,
authentication, encrypted secrets, backups, volume persistence and deployment
upgrades. Keep platform adapters explicit; do not build a second domain model.

Design acceptance can establish that packages identify logical files rather than
Cloudflare addresses. **Actual Cloudflare ↔ Docker restore/import parity requires
both runnable deployments and non-empty validation at that later milestone.**
FP does not claim Node/local availability merely because its interfaces allow it.
For the intended individual/research-group scale, PostgreSQL, Redis, Kubernetes
and distributed workers are not prerequisites. The longer-term order is in
[Long-term application roadmap](./LONG_TERM_ROADMAP.md).

### Search performance

Do not add FTS5 merely because source scanning is theoretically less scalable.
Add it when representative Project sidebar datasets or measured latency show a
real need.

The preferred optimization remains a rebuildable SQLite FTS5 candidate backend
that preserves existing ranking, lifecycle, resolver, and stable-target
contracts in D1 and compatible self-hosted SQLite.

### Permanent deletion and backlinks

Permanent deletion remains disabled through Project MVP. `project_items` creates
the natural reverse relation needed for future safety, but backlink counts and UI
are not required for alpha or MVP.

A later safety review may count distinct Projects, add conflict reporting,
privileged authorization, final concurrency checks, and tombstone creation.
Repeated occurrences in one Project must not be misrepresented as several
Projects.

### Quality and operations

Every schema phase preserves:

- fresh ordered migrations in host SQLite and D1/workerd;
- focused contract tests and complete test/build gates;
- complete export integrity;
- provider-verified content-addressed reuse with fail-closed outage behavior;
- no physical locator exposure;
- no unauthorized cross-layer mutation;
- isolated remote deployment requirements;
- an initial performance target around 200–300 nodes and 300–500 edges, with
  stress testing around 500 nodes and 800 edges.

## Later capabilities

Only after Project MVP and the deterministic read model are stable should the
roadmap consider:

- optional manual or edge-informed Reading ordering after real use;
- revision pinning to real source history;
- semantic or hybrid search;
- further evaluation of read-only LLM insight on approved Project excerpts;
- suggested connections that require user confirmation;
- advanced consistency dashboards;
- real-time multi-user collaboration;
- advanced automatic layout and edge routing.

The assistant receives text selected by the user. Saved output becomes ordinary
Project-owned Markdown or an individual sample or process note through an
explicit action in the relevant editor.

## Release milestones

| Milestone | Required capabilities and current state |
| --- | --- |
| Foundation → Project v1 shape | Earlier Project and backend fundamentals are delivered; retain their reference/Canvas/save/media regression behavior. |
| Integrated FP2–FP5 development | Native File/S3, bounded migration jobs, paired Sample+Project copy packages and system backup/restore **implemented, locally/remotely CI-qualified and merged** through #251; actual deployed/provider acceptance remains open. |
| C4 / 5D / 5E | Bounded local development completed; keep physical-device, OS-input and deployed-runtime acceptance gaps visible. |
| 5F integrated UX | In progress through #270. Historical Retry/group/motion, Storage/Package and Recovery scopes remain preserved; Recovery control continuity passed its selective integration CI. Current File preview passed app/11-mounted/build/native2 in their exact c50/a7/23b8 scopes, with normal closure and five physical SQLite checks; its own-head Verify/Map pairs and all15 checks passed before #271 ordinary merge. Desktop File/Package saved-job continuity is integrated in #274 and File390/dark in #275. Package390/dark is integrated in #277 with complete own-head and post-merge CI. Storage Settings Refresh is integrated in #278. Package Refresh and both initial Start202 focus cases are integrated in #279 with complete own-head/post-merge CI. Three complementary390/dark cases now pass at the same2d07 producer/c3c102 QA, each originalTEN10PASS; this additive QA/evidence adoption requires its own CI. The desktop File original final-carrier failure and separate corrected offline PASS remain distinct. Whole5F/device/provider acceptance stay open. |
| 6A6 / 6B | Combined-tree review, complete local/default remote gates and implementation merge passed at `af8f374` / `aa497d9`. Remaining serving/schema, physical-device, provider/operational and scoped release acceptance is open. |
| First integrated V3 release | Existing product plus **explicitly qualified enabled** FP2–FP5 scope. Capabilities awaiting live evidence remain unavailable/deferred rather than incorrectly marked unimplemented or enabled. |
| Portable runtime | **RT1–RT6 unfinished.** The current selected Node/local File/runtime source has fresh same-head25 qualification with exact first-close and process custody. Its bounded development integration is separate from same-app Job dispatch, complete domain/resource policy, runnable CLI/artifacts, Docker volumes/upgrades and actual cross-runtime recovery. |
| Group collaboration | Small-group membership and complete resource authorization, after runtime/identity boundaries are qualified. |

## Immediate next PR order

1. Continue from merged **#279** development integration `88ed9885`. Preserve
   exact source/tree receipts through #270, current V26 and paired historical
   readers, and every failed/cancelled/skipped outcome. #260 remains closed as
   superseded; Drafts #199/#200 remain alternatives.
2. Preserve native focus2 and enabled Storage read/admin4+JWT6 original scopes,
   plus the separate f88 strict24-mounted/fresh-build/390read-only and original2
   draft-write/revision/layout passes. Continue genuine package previews and
   recovery presentation, then qualify the coherent integration head. Provider
   activation and whole5F acceptance remain separate. Preserve the exact current
   File preview qualification and #271 merge, then retain desktop saved-job
   qualification and the passed complementary390/dark scope without enabling the executor. Complete the current
   restricted Node composition and File/Job integration in parallel.
3. Continue remaining bounded **5F-1** (cross-page language/control), **5F-2** (read/retry, focus,
   uncertain-write and recovery identity), then **5F-3** (realistic integrated
   responsive/theme/accessibility and source-data workflows).
4. In parallel run the finite measured CI/performance/maintenance lane: first
   instrument cost, then address only demonstrated save, projection, refetch,
   archive or verification bottlenecks in separately reviewable changes.
5. Close **6A6**, then **6B** with a capability/acceptance matrix for every FP2–FP5
   feature proposed for enablement. Qualify exact real providers, migration
   execution, current-version nonempty recovery, fresh target provisioning,
   paused restored execution, physical input, live endpoints and handoff.
6. Prepare the integration-to-`main` release only for the **tested enabled scope**.
   Explicitly defer unsafe/unqualified capabilities at server-side gates; reconcile
   main ancestry, deployment runbook and unchanged previous File addresses.
7. After the release, plan complete Node/Docker local-volume distribution,
   cross-deployment portability, then group-wide resource authorization. Optional
   derivation/LLM/search features remain separate measured decisions.

## Work that should not happen next

The next phase should not be:

- more standalone Search-page product polish;
- a Text-first Project editor disconnected from Map occurrences;
- a mega-editor that owns references, attachments, and Canvas nodes internally;
- FTS5 synchronization before measured scale requires it;
- permanent-delete endpoints before the later safety review;
- live webpage iframe preview;
- real-time collaboration before the single-user save/revision model is stable;
- one unbounded whole-product visual mega-PR or global selector-normalization
  pass;
- treating the additive FP1k schema as runtime authority, skipping the shadow/
  catch-up ledger, or hiding capability changes inside behavior-preserving Phase
  6A/remaining Phase 5 PRs;
- a replacement V3 implementation or another long-lived integration branch;
- a repository-wide `apps/` / `packages/` / workspaces move without an independent
  build or distribution requirement;
- a Docker-specific fork or premature full deployment work before the reviewed
  file/configuration/job contracts;
- LLM features before the deterministic Project workflow is usable.
