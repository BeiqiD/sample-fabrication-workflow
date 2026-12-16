# Source CI fixture cost qualification

## 2026-12-15 delivery checks

An upload test exceeded the default five-second limit on Node 24.22.3
both in the deployment suite and in a focused run. Earlier loaded runs
also timed out in the File migration size limit, corrupt registration
winner and V20/V21 negotiation cases. All four keep their original deadlines.

The [fixture helper](../test/pristine-reference-database.ts) runs the actual
empty installation through `0018` once per participating test file. Before
opening independent copies it checks the backup against the live SQLite
schema, typed rows and rowids. Each case still performs its own admission,
provider operations and fault injection. Migrations after `0018` run in each
copy, so research package and recovery installation identifiers are fresh.
The FabuBlox suite also saves an empty `0017` image before applying `0018`.
Other earlier generations use the original migration path. The independent
V21 whole-file and split-SQL comparison still replays both chains directly.

The tests check that writes, admissions and uploaded bytes stay isolated
and that installation identifiers and recovery incarnations differ.
The initial focused runs passed all 66 cases on both Node 24.19.0 and 24.22.3.
The longest observed case took 3.84 and 3.68 seconds respectively.
These individual timings exclude file setup and vary with host load.

The [hosted run at 0230be8](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/49612029293/job/152783669133)
then timed out in two File migration cases. The file-backed fixture committed
each trigger change and insert individually. It now seeds the nine affected
tables in one transaction and reinstalls their 48 triggers in creation order.
All 775 triggers are present when the transaction commits. Job admission,
dispatch, concurrency and cleanup still run outside the fixture transaction.

With a disk-backed temporary directory on Node 24.22.3, preparing 101 Files
on the same migrated database image took 5.79 seconds before and 53 ms after
the change. The comparison used the same clock and verified the schema,
typed rows, rowids, trigger order per table, integrity and foreign keys.
The full 26-case migration suite passed with a longest case of 1.53 seconds
on that host. In the [subsequent hosted run](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/49617776350/job/152804371344),
the size and concurrency cases took 837 and 515 ms respectively.

The `0025` FabuBlox repeated-import case passed on that runner but exceeded
five seconds in a local deployment run. In separate instrumented runs on
Node 24.22.3 with temporary files on disk, preparing this database took
2.78 seconds from scratch and 1.20 seconds from the verified `0018` copy.
The test checks the schema generation and empty import ledger before the
first request. It still submits two independent versions, replays both
requests and verifies the original diagram bindings and provider call counts.
All 79 focused cases passed on Node 24.19.0 and 24.22.3 with disk-backed
temporary files. The `0025` repeat import took 1.86 and 2.10 seconds respectively.

Two tests on `c778b78` exceeded their respective budgets under load. The
File write-start test took 5.14 seconds locally against a five-second limit.
The [hosted backup comparison](https://github.com/BeiqiD/sample-fabrication-workflow/actions/runs/49642809957/job/152894045956)
took 22.04 seconds against a 20-second limit. The File suite now opens
independent copies for both the expiring and indefinite hold cases.

The historical backup test still reads and checks all 22 migration hashes
for each of its three readers. It builds the first on-disk database from
the pinned SQL, saves a verified copy immediately after `0018`, and uses
that empty database for the other two readers. All three run `0019` through
`0022` on disk. The test checks independent research and recovery identities
and recovery incarnations, seeds each database, then installs the holds
twice per reader and compares the complete results.

In a separate instrumented run on Node 24.22.3 with one worker and a
disk-backed temporary directory, write-start took 3.06 seconds before
and 1.44 seconds after the change. Backup comparison took 10.87 and
5.16 seconds respectively. The first 18 migrations ran once per suite,
down from 12 executions in the File suite and three in the backup test.
These local timings exclude suite setup. Both original deadlines remain in effect.

The nine suites below passed all 93 tests on Node 24.19.0 and 24.22.3
with three workers and no timing instrumentation. The two write-start
timings were 1.71 and 1.55 seconds, and the backup comparison took 6.36
and 6.79 seconds respectively. To include filesystem costs, set `TMPDIR`
to a private directory on disk before running the command.

```sh
npx vitest run --maxWorkers=3 worker/uploads/native-file-ingress.test.ts \
  worker/blob-integrity-routes.test.ts worker/files/jobs/migration-kernel.test.ts \
  worker/export-v21-protocol.test.ts worker/reference-test-support.test.ts \
  worker/imports/fabublox-authority.test.ts worker/files/shadow-schema-invariants.test.ts \
  worker/recovery/backup-holds.test.ts worker/recovery/backup-holds-workerd.test.ts
```

## Earlier S3 reader and File-job qualification

This slice removes repeated SQLite fixture setup from the native S3 reader and independent File-job authorization tests. It changes no application, SQL migration, provider operation, authorization decision, test assertion or test deadline. Each case opens a fresh physical database and constructs fresh environment, policy, capability, credential and provider-object state.

## Source and preserved failures

The baseline is `7cdee5198188bcafc0b9e8703ac77451d0179234`, tree `c7bcea5d47ed70bb40aec56ed424e58ed6c4702a`. Both private copies came from `git archive`, without application state or build output, and shared only installed dependency files. Measurements ran sequentially in the explicitly quiescent development environment on Node `v24.19.0`; the finite focused runs used one worker and retained every existing deadline, including the default 5,000 ms case deadline.

The earlier failed runs remain evidence: PR252 post-merge run `38062074458` timed out in the V21 exact-rowid restore and four File-job authorization cases; the first local foundation gate timed out in the native reader case that constructs two fixtures; PR253 push run `38062827256` timed out in V21 restoration. PR253 run `38062853279` passed all source tests and later failed a separate mounted focus test. These distinct failures are not replaced by the focused passes below. This fixture slice does not claim to repair the V21 or mounted failures.

## Actual cost and equality checks

A finite native SQLite probe executed the original migration chains and exact authorization seeds. Its immutable receipt is `/tmp/source-ci-deadline-7cdee51-measurement-attempt2.json`. The first probe stopped on a Node SQLite null-prototype metadata assertion before qualifying anything; its failure log is retained separately. The corrected probe checked the numeric `foreign_keys` property and wrote a fresh receipt.

| Actual operation | Observed milliseconds |
| --- | ---: |
| Replay all 22 current migration files | 1,018.53 |
| Open fresh current-schema backup copies with foreign keys enabled | 1.78–2.06 |
| Original authorization per-case trigger removal, seed and restoration | 230.62 |
| Prepare the same authorization seed once in memory | 148.17 |
| Open independent prepared authorization copies | 1.58–1.78 |

The authorization fixture reinstalls 737 trigger definitions totaling 1,113,700 SQL bytes per original case. The 22 current migration inputs total 2,009,331 bytes. The probe compared the complete ordered `sqlite_schema`, every non-internal table, native cell storage types, hidden int64 rowids and primary-key ordering of `WITHOUT ROWID` tables. It checked foreign keys and all restored trigger definitions. Native `backup`, followed by a fresh physical copy, retained a witnessed hidden rowid of `9007199254740993` exactly. No `VACUUM` or table reconstruction is used for the new pristine images.

Each test file independently checks its prepared database against the real migrated image before running cases. The authorization fixture compares schema before and after its exact seed, so missing or changed trigger DDL fails setup. Added isolation cases mutate accepted jobs, allowlists, candidate revisions, credential availability and provider objects in one case database, then check fresh independent state and existing publication/provider behavior in another.

## Focused before and after

The immutable baseline run passed 42/42 cases across the native reader, authorization and untouched V21 protocol files. The candidate passed 44/44, including two added isolation cases.

| Timed case bodies | Baseline | Candidate |
| --- | ---: | ---: |
| Native reader, existing 21 cases; candidate additionally includes isolation | 26,599.73 ms | 2,505.72 ms |
| Native reader existing two-fixture revision race | 2,438.19 ms | 198.13 ms |
| Authorization, existing 10 cases; candidate additionally includes isolation | 2,474.99 ms | 530.24 ms |
| Existing simple authorization policy cases | 237–250 ms | 39–44 ms |
| Untouched V21 exact-rowid restoration control | 2,040.21 ms | 1,843.07 ms |

These are reported case-body spans, excluding file-level setup. The unchanged export control varied between runs; its variation is not an effect attributed to this patch. The baseline and candidate JSON reports are `/tmp/source-ci-deadline-7cdee51-{baseline,candidate}-focused-attempt1.json`. A narrow strict typecheck of both touched test files and the helper passed; it also exposed and corrected an existing zero-argument mock signature while preserving its primary-session assertion. The final run after that type-only correction passed 33/33 cases in the two touched files; its JSON report is `/tmp/source-ci-deadline-7cdee51-candidate-final-attempt1.json`.

Reproduce the focused behavior qualification with:

```sh
npx vitest run worker/storage/native-s3-byte-reader.test.ts worker/files/jobs/worker-runtime-authorization.test.ts worker/export-v21-protocol.test.ts --maxWorkers=1
```

## Limits

This is one finite, sequential before/after qualification on the development host with owned scratch SQLite files under `/tmp`. It demonstrates removal of measured repeated setup work, not guaranteed CI wall time or a repair of unrelated failures. Full source, native, mounted and remaining mandatory gates must still pass on the final integrated commit. Application recovery continues to replay and authenticate its own migrations and every provider/auth assertion remains active.
