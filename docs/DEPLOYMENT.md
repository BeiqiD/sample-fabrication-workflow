# Deploying Sample Fabrication Workflow

This guide describes a fresh installation. All names and identifiers below are placeholders. Each deployment must use resources owned by its own Cloudflare and storage accounts; never copy another installation's database ID, bucket name, hostname, Access audience, WebDAV path, or credentials.

The recommended production workflow is GitHub plus Cloudflare Workers Builds. It can be configured entirely through the GitHub and Cloudflare web interfaces.

## Prerequisites

- A GitHub fork of this repository.
- A Cloudflare account with Workers, D1, and R2 enabled.
- A hostname for the app: either a `workers.dev` hostname or a custom domain in your Cloudflare account.
- A Cloudflare Access identity provider and an Allow policy for the intended users.
- Optional: a supported managed-storage account for unchanged original-file attachments.

## 1. Create isolated storage resources

In the Cloudflare dashboard:

1. Go to **Storage & databases → D1** and create a new database.
2. Copy its database name and database ID.
3. Go to **Storage & databases → R2** and create one private bucket.

The binding names are part of the application contract:

- D1 must be exposed to the Worker as `DB`.
- R2 must be exposed to the Worker as `ASSETS`.

The resource names and IDs behind those bindings are installation-specific. The R2 bucket stores workbooks, diagrams, and compressed inline images. Do not create a second R2 bucket for unchanged original attachments; those use the optional `ManagedStorage` adapter.

## 2. Configure the deployment environment

The checked-in `wrangler.jsonc` contains only application-level configuration. It deliberately omits Worker names, routes, D1 and R2 resource identifiers, and authentication values.

In the Worker's **Settings → Builds → Variables and secrets**, add these Build Variables:

| Variable | Value |
|---|---|
| `DEPLOY_WORKER_NAME` | The existing Worker name |
| `DEPLOY_D1_DATABASE_NAME` | The existing D1 database name |
| `DEPLOY_D1_DATABASE_ID` | The existing D1 database UUID |
| `DEPLOY_R2_BUCKET_NAME` | The existing private R2 bucket name |
| `DEPLOY_WORKERS_DEV` | `true` for a `workers.dev` deployment; otherwise `false` |

These identifiers are not credentials, so Build Variables are sufficient. The build generates `.wrangler/deploy.jsonc`, which is ignored by Git. Missing or malformed variables stop the build before migration or deployment; the generator never guesses or provisions a resource.

The generator also pins the Cloudflare account and the R2 physical namespace for
[durable import requests](./FP1_DURABLE_IMPORT_ACCEPTANCE.md). It reuses the standard
`CLOUDFLARE_ACCOUNT_ID` (or legacy `CF_ACCOUNT_ID`) if supplied. Otherwise it runs
the installed Wrangler's noninteractive `whoami --json` with the existing build
authentication and accepts exactly one account. An ambiguous or unavailable
account stops configuration; multi-account installations must supply the intended
standard account variable. No additional login or credential is introduced.
The generated `R2_BOOTSTRAP_NAMESPACE` runtime value contains only the account
and bucket identity. Do not edit it independently of the actual R2 binding.

Do not add deployment identifiers back to `wrangler.jsonc`. Do not commit authentication secrets, storage passwords, Access identifiers, generated configuration, or deployment hostnames.

## 3. Connect the fork to Cloudflare Workers Builds

In **Cloudflare Dashboard → Workers & Pages**:

1. Create a Worker or connect an existing Worker to the GitHub fork.
2. Select `main` as the production branch.
3. Use the repository root as the root directory.
4. Set:

   ```text
   Build command:
   npm run build:deploy

   Deploy command:
   npm run deploy:remote
   ```

5. Under **Settings → Build → Branch control**, disable builds for non-production branches.

Workers Builds generates the deployment configuration and runs one Vite build.
The deploy command uploads that existing Worker bundle and its static assets.
Tests, TypeScript checks, migration checks, Worker smokes and artifact validation
run separately with `npm run verify:ci` locally or in GitHub Actions.

On non-`main` pushes and pull requests targeting `main` or
`v2/backend-foundation`, the [Verify workflow](../.github/workflows/verify.yml)
also runs a read-only `deployment-rehearsal` job. It builds once with synthetic
Cloudflare identifiers, checks the generated configuration against the built
Worker, exercises that artifact with isolated local D1 and R2, and gives the
same artifact to Wrangler with `--dry-run`. The built Worker must serve
`/api/health`, reject anonymous requests to `/api/ready`, and return
`{"ok":true}` to a signed local test identity on `/api/ready`. The ephemeral key
and the local database stay within the job. No Cloudflare secret is required.
Workers Builds owns publication to the configured branch's Worker. Confirm the
serving version and authenticated readiness after publication.

Before the smoke tests, the job fingerprints the complete build directory,
the generated configuration and redirect, and the npm lockfile. After the
dry run it checks the Worker module in Wrangler's fresh output directory
against the tested file and compares both fingerprints. The successful
`deployment-rehearsal` artifact contains the commit, SHA-256 checksums and
client file count. It contains no bindings or application data. The Worker
and lockfile checksums cover the original bytes. The client and build checksums
cover sorted pairs of relative paths and file digests. For the build checksum,
the [fingerprint script](../scripts/qa/phase5f/deployment-fingerprint.mjs)
verifies Vite's `configPath` and `userConfigPath` against this checkout's
`.wrangler/deploy.jsonc` before serializing the built JSON configuration
with those two paths relative to the repository. This permits comparison
between runner workspaces using the same build inputs and synthetic bindings.

Treat the artifact as evidence of a local rehearsal on the runner. Confirm
the serving version on Cloudflare independently.

The [browser check](../scripts/qa/phase5f/browser-deployment.mjs) runs the
checklist in section 5 on that bundle before the dry run. It uses a synthetic
workbook and a signed loopback session. It verifies preview and confirmation,
sample comments, WebP conversion, external links, disabled original-file upload
on an unconfigured installation, assistant preview and the actual downloaded ZIP.
The [assistant check](./ASSISTANT_20261216.md) uses a dummy key, verifies that
unsaved notes stay out of the preview and makes no model call. The test
compares its contents against the API manifest and the original workbook bytes.
To repeat it locally after a rehearsal build, set `CHROMIUM_PATH` to the
installed browser and `PLAYWRIGHT_MODULE_PATH` to the `playwright-core@1.57.0`
package directory. Use Node 24 and Python 3.

```sh
out="$(mktemp -d)"
node scripts/verify-deployment-bootstrap.mjs
node scripts/qa/phase5f/deployment-fingerprint.mjs > "$out/before.json"
npm run verify:project-worker-artifact
node scripts/qa/phase5f/browser-deployment.mjs
npm run deploy:remote -- --dry-run --outdir "$out/prepared"
node scripts/qa/phase5f/deployment-fingerprint.mjs "$out/prepared" > "$out/after.json"
cmp "$out/before.json" "$out/after.json"
```

Apply schema changes separately with `npm run db:migrate:remote` before deploying
a release that needs them. A normal code deployment does not run migrations.
For a standalone build and deploy, run `npm run deploy`; `deploy:remote` consumes
the artifact already produced by `build:deploy`.

Do not use that remote-migration command for preview branches. If previews are introduced later, give them a separate Worker, hostname, D1 database, R2 bucket, and deploy command.

### v3 integration branch gate

`v2/backend-foundation` is an integration branch, not the production branch.
Use its dedicated development resources and run the
[v3 backend validation](./V3_BACKEND_FOUNDATION.md#v3-deployment-gate)
locally or in GitHub Actions. Apply its schema changes as a separate operation.

The normative requirements are in
[blob lifecycle contract](./BLOB_LIFECYCLE_CONTRACT.md), and the current code
slice is tracked in
[blob lifecycle implementation plan](./BLOB_LIFECYCLE_IMPLEMENTATION_PLAN.md).
The gate requires one concurrency-safe retention-edge definition across
submission cancellation, scheduled cleanup, complete export, and future
permanent-delete planning.

Shared uploads, unfinished/retryable submissions, archived sources, and
soft-deleted ready sources must remain protected. Full export must preserve all
database rows, package each available blob once, and record unavailable bytes
in `export-warnings.json` instead of aborting the ZIP.

The repository now provides dedicated focused checks:

```text
npm run verify:blob-lifecycle
npm run verify:reference-foundation
npm run verify:ci
npm run verify:v3-deployment
```

The complete CI and explicit local deployment-validation commands use the same leaf-check inventory in
`scripts/verification-plan.mjs`. Each runs the source and mounted suites, export
type contract, migrations, required Worker smokes and one production build. The
deployment profile selects `build:deploy`; its final Project smoke consumes that
built Worker and client assets with isolated local D1/R2 and test authentication.
It does not rebuild using local deployment bindings or contact remote storage.
The Map bundle check follows the initial static import graph, including indirect
imports and module preloads. Focused domain commands remain available for local
iteration and may each build their own artifacts.

Use `node scripts/run-verification.mjs --mode ci --list` (or `--mode deploy`) to
inspect the exact checks without executing them. The independent Map performance
workflow retains its focused checks and its own build; main-job deduplication
does not imply artifact sharing across workflow jobs. Custom commit-status
contexts retain fixed names across pending, success, failure and unexecuted
checks, with details and timing in the workflow log/summary.

The reference gate combines detailed host-SQLite tests, the ordered Wrangler
local D1 migration check, and a Miniflare/workerd smoke that invokes the unified
Worker's resolver endpoint with all nine v1 adapters and 200 distinct targets.
Run these checks and the complete test suite locally or in GitHub Actions.
They are excluded from the Cloudflare build and deploy commands so the hosted
pipeline only generates configuration, bundles, and uploads the existing artifact.

Until the exact integration head passes this gate and an operator explicitly
authorizes activation:

- do not apply v3 migrations to a remote D1 database;
- do not deploy the v3 Worker;
- keep non-production branch builds disabled;
- do not change the production resources used by `main`.

## 4. Protect the application with Cloudflare Access

Before storing real sample data:

1. In Cloudflare Zero Trust, create a **self-hosted Access application** for the complete hostname that will serve the app.
2. Add an Allow policy for the intended people or identity groups.
3. Copy the Access team domain and the application's Audience (AUD) tag.
4. Open the Worker, then go to **Settings → Variables and Secrets**.
5. Add these Runtime Variables:

   ```text
   AUTH_MODE=access
   ACCESS_TEAM_DOMAIN=https://<YOUR_TEAM>.cloudflareaccess.com
   ACCESS_AUD=<YOUR_ACCESS_APPLICATION_AUD>
   ```

6. Optionally add:

   ```text
   ALLOWED_EMAILS=user-one@example.org,user-two@example.org
   ```

`ALLOWED_EMAILS` is a second allowlist checked after the Access JWT has been validated. It is not a replacement for an Access policy.

Historical File evidence adjudication has a separate operator boundary. To grant
that capability to a reviewed operator, configure the Runtime Variable
`FILE_EVIDENCE_OPERATOR_EMAILS` as a comma-separated list of exact email addresses.
The server checks this list against the validated Access identity on every
evidence command. Application access, `ALLOWED_EMAILS`, request headers and
`AUTH_MODE=disabled` do not grant this capability. An absent, empty or malformed
operator list disables adjudication; existing read-only evidence review remains
available. The application reports only the current user's capability, never the
configured list. Deploying code does not select or grant an operator.

An operator's confirmation records a present-day classification and the cited
basis for the original storage binding. It does not create an upload receipt or
verify file bytes. Keep unknown history blocked and provide no credentials in
the evidence statements. Conversion remains a separate explicit operation.

These values describe the runtime environment but are not credentials. Actual tokens, passwords, and client secrets must use encrypted Secrets instead. The base Wrangler configuration sets `keep_vars: true`, so deployments preserve Runtime Variables managed in the Cloudflare dashboard.

The application is fail-closed when `AUTH_MODE=access`: protected API routes reject requests if Access is absent, misconfigured, or supplies an invalid issuer/audience.

## 5. Deploy and verify

Push or merge the application version to the production branch configured in Workers Builds. It should:

1. Install dependencies.
2. Generate the deployment bindings and build the Worker and client assets once.
3. Upload those artifacts with Wrangler.

Run complete verification separately before merging. When the release changes
the schema, run `npm run build:deploy` and `npm run db:migrate:remote` from a
checkout with the intended deployment variables before uploading that release.
Check the build log for bundle completion and deployment success; migration
results are in the separate migration command's output.

Then verify:

1. An unauthenticated request to a protected API route is rejected.
2. After Access sign-in, `/api/ready` returns:

   ```json
   { "ok": true }
   ```

3. Create a disposable Sample and add a text Comment.
4. Add a compressed inline image and an external attachment link.
5. Confirm file-upload controls remain disabled if managed storage is not configured.
6. Import a representative FabuBlox workbook through the preview/confirm flow.
7. Download a ZIP export and inspect `export-manifest.json`, `export-warnings.json` when supported by that version, and at least one packaged asset.

## 6. Optional unchanged original-file attachments

Without managed storage, the system still supports text, compressed inline images, and URL-only attachment links.

The included SWITCHdrive adapter uses HTTPS WebDAV with a dedicated App Passcode. In the Worker's **Variables and Secrets**, add:

| Secret | Value |
|---|---|
| `MANAGED_STORAGE_PROVIDER` | `switchdrive` |
| `SWITCHDRIVE_WEBDAV_URL` | The complete WebDAV URL copied from your SWITCHdrive account |
| `SWITCHDRIVE_USERNAME` | The username shown when the App Passcode is created |
| `SWITCHDRIVE_APP_PASSWORD` | The dedicated App Passcode, not the SWITCH edu-ID password |
| `SWITCHDRIVE_ROOT` | A folder name owned by this application |

After deploying the secrets, sign in and inspect `/api/storage/status`. `available: true` means the server-side WebDAV check succeeded and original-file controls can be enabled.

The browser never receives the WebDAV credentials. Original bytes are streamed unchanged to managed storage, while D1 stores only submission state, paths, hashes, sizes, and related metadata.

## Upgrades

For an existing installation:

1. Review the release diff and new migrations before merging.
2. Run verification locally or in GitHub Actions, and apply new schema migrations separately.
3. Merge the tested version into the configured production branch.
4. Confirm the build log and `/api/ready`.
5. Run a small workflow smoke test when a release changes imports, Comments, Runs, or storage.

Applied D1 migrations are recorded and are not executed again.

### Current disposable integration installation: in-place S2 rebuild

The owner has authorized rebuilding the existing disposable integration D1
in place. Follow the [current S2 procedure](./BACKEND_DISPOSABLE_S2_CUTOVER.md)
and its recorded execution checkpoint. This installation keeps the current
Worker, D1 database ID and `DB` binding, R2 bucket and `ASSETS` binding, and
SWITCHdrive provider, root and credentials. Preserve its existing `DEPLOY_*`
Build Variables, hostname and Access settings; no new storage-root build input
or replacement resources are required.

Rebuilding the application schema and migration ledger is a controlled
maintenance operation against the explicitly confirmed disposable database.
Stop old application writers and serialize builds before executing that
procedure, then initialize the final S2 schema, deploy the verified matching
application and complete acceptance before restoring normal access. Ordinary
`deploy:remote` uploads the already built artifacts; database maintenance and
schema migration are separate commands. This one installation's authorized rebuild
does not change the upgrade or recovery procedure for installations that must
preserve their data.

## Local development and CLI deployment

Local development is optional:

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

`AUTH_MODE=disabled` is only for local development. Local D1/R2 simulations do not contain production data by default.

An operator who prefers Wrangler can export the required `DEPLOY_*` values in a trusted shell and deploy from a trusted checkout:

```bash
npm run verify:ci
npm run deploy
```

For a schema-changing release, run `npm run build:deploy` followed by
`npm run db:migrate:remote` before `npm run deploy:remote`. Complete v3 lifecycle
validation can also be run explicitly with `npm run verify:v3-deployment` in the
local checkout; Cloudflare Workers Builds does not execute it.

## Backup and recovery

- Keep periodic full-system ZIP exports outside the Cloudflare account.
- D1 Time Travel can restore database state within the retention window offered by the account plan.
- Before any destructive restore, create a fresh export and record the current D1 bookmark.
- Managed original files are backed up according to the external storage provider's own retention and recovery rules.
- Treat export warnings about missing or unavailable bytes as integrity incidents; preserve the database export and investigate the provider separately.

## Security checklist

- No credentials or installation-specific identifiers are committed to Git. Each environment supplies its own Build Variables, Runtime Variables, and Secrets in Cloudflare.
- The complete application hostname is covered by Access.
- The Worker validates the Access JWT issuer and audience.
- Sensitive runtime values are encrypted Worker Secrets; non-secret runtime configuration uses Runtime Variables.
- D1 and R2 belong to the installing account and are not shared with another deployment.
- Preview branches cannot migrate or write production storage.
- Original-file credentials stay server-side and are never returned to the browser.
