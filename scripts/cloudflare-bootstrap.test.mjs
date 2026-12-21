import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { test } from "node:test";
import { deploymentFingerprint } from "./qa/phase5f/deployment-fingerprint.mjs";
import { assertDeploymentBootstrapAgreement, cloudflareR2Namespace, installedWranglerWhoami, localInstallationId,
  localR2Namespace, resolveCloudflareAccountId, verifyDeploymentBootstrap } from "./lib/cloudflare-bootstrap.mjs";

const run = promisify(execFile);
const ROOT = resolve(import.meta.dirname, "..");
const ACCOUNT = "a".repeat(32);
const UUID = "ed52e1b3-bc58-4bad-9aab-c803cfa6f14c";
const RECOVERY_UUID = "421265f5-7216-4db7-91f5-1913d0b47d3f";
const ENV = { DEPLOY_WORKER_NAME: "test-worker", DEPLOY_D1_DATABASE_NAME: "test-database",
  DEPLOY_D1_DATABASE_ID: UUID, DEPLOY_R2_BUCKET_NAME: "test-bucket", DEPLOY_WORKERS_DEV: "false", CLOUDFLARE_ACCOUNT_ID: ACCOUNT };

test("deployment account selection reuses explicit Wrangler precedence without queries", async () => {
  const whoami = () => { throw new Error("must not query"); };
  assert.equal(await resolveCloudflareAccountId({ env: { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CF_ACCOUNT_ID: "b".repeat(32) }, whoami }), ACCOUNT);
  assert.equal(await resolveCloudflareAccountId({ env: { CF_ACCOUNT_ID: ACCOUNT }, whoami }), ACCOUNT);
  for (const value of ["", "unknown", "A".repeat(32), ` ${ACCOUNT}`, null]) {
    await assert.rejects(resolveCloudflareAccountId({ env: { CLOUDFLARE_ACCOUNT_ID: value, CF_ACCOUNT_ID: ACCOUNT }, whoami }), /could not be resolved safely/);
  }
});

test("account lookup accepts only a sole authenticated account and redacts every failure", async () => {
  const resolveIdentity = (value) => resolveCloudflareAccountId({ env: {}, whoami: async () => value });
  assert.equal(await resolveIdentity(JSON.stringify({ loggedIn: true, accounts: [{ id: ACCOUNT, name: "private name" }] })), ACCOUNT);
  for (const value of ["private token not json", "null", JSON.stringify({ loggedIn: false, accounts: [{ id: ACCOUNT }] }),
    JSON.stringify({ loggedIn: true, accounts: [] }), JSON.stringify({ loggedIn: true, accounts: [{ id: ACCOUNT }, { id: ACCOUNT }] }),
    JSON.stringify({ loggedIn: true, accounts: [{ id: "not an account" }] })]) {
    await assert.rejects(resolveIdentity(value), (error) => error.message === "Cloudflare deployment account could not be resolved safely");
  }
  for (const cause of [new Error("token=private; authentication denied"), Object.assign(new Error("timeout private token"), { killed: true, code: "ETIMEDOUT" })]) {
    await assert.rejects(resolveCloudflareAccountId({ env: {}, whoami: async () => { throw cause; } }),
      (error) => error.message === "Cloudflare deployment account could not be resolved safely" && error.cause === undefined);
  }
});

test("installed whoami invocation is noninteractive, bounded, and never extracts a token", async () => {
  let calls = 0;
  const value = await installedWranglerWhoami({ root: ROOT, env: { CI: "false", WRANGLER_SEND_METRICS: "true" },
    executeCommand: async (command, args, options) => {
      calls += 1;
      assert.equal(command, process.execPath);
      assert.match(args[0], /wrangler-dist\/cli\.js$/);
      assert.deepEqual(args.slice(1), ["whoami", "--json", "--config", resolve(ROOT, "wrangler.jsonc")]);
      assert.equal(options.timeout, 30_000);
      assert.equal(options.maxBuffer, 1024 * 1024);
      assert.equal(options.env.CI, "true");
      assert.equal(options.env.WRANGLER_SEND_METRICS, "false");
      assert.equal(options.shell, undefined);
      return { stdout: "safe-json", stderr: "private diagnostics" };
    } });
  assert.equal(value, "safe-json");
  assert.equal(calls, 1);
});

test("local identity survives concurrency and corruption is never replaced", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "r2-installation-"));
  try {
    const ids = await Promise.all(Array.from({ length: 10 }, () => localInstallationId(root)));
    assert.equal(new Set(ids).size, 1);
    assert.equal(await localInstallationId(root), ids[0]);
    assert.equal(await localInstallationId(root, UUID), UUID);
    assert.match(localR2Namespace(ids[0], "local-bucket"), /^\{"kind":"local-r2","installationId":/);
    assert.notEqual(localR2Namespace(ids[0], "local-bucket"), cloudflareR2Namespace(ACCOUNT, "local-bucket"));
    await writeFile(resolve(root, ".wrangler/local-installation.json"), "private malformed data");
    await assert.rejects(localInstallationId(root), /could not be loaded safely/);
    assert.equal(await readFile(resolve(root, ".wrangler/local-installation.json"), "utf8"), "private malformed data");
  } finally { await rm(root, { recursive: true, force: true }); }
});

async function fixture() {
  const root = await mkdtemp(resolve(tmpdir(), "r2-config-"));
  await mkdir(resolve(root, "scripts/lib"), { recursive: true });
  for (const file of ["wrangler.jsonc", "scripts/generate-wrangler-config.mjs", "scripts/lib/cloudflare-bootstrap.mjs"]) await cp(resolve(ROOT, file), resolve(root, file));
  await symlink(resolve(ROOT, "node_modules"), resolve(root, "node_modules"), "dir");
  return root;
}

test("generator pins the same cloud account and bucket into config and namespace without copying other environment values", async () => {
  const root = await fixture();
  try {
    await run(process.execPath, ["scripts/generate-wrangler-config.mjs"], { cwd: root, env: { ...ENV, AUTH_MODE: "access", SWITCHDRIVE_APP_PASSWORD: "never-copy-private" } });
    const config = JSON.parse(await readFile(resolve(root, ".wrangler/deploy.jsonc"), "utf8"));
    assert.equal(config.account_id, ACCOUNT);
    assert.deepEqual(config.vars, { R2_BOOTSTRAP_NAMESPACE: cloudflareR2Namespace(ACCOUNT, "test-bucket") });
    assert.equal(config.r2_buckets[0].bucket_name, "test-bucket");
    assert.equal(config.keep_vars, true);
    assert.equal(JSON.stringify(config).includes("never-copy-private"), false);
    const base = JSON.parse(await readFile(resolve(root, "wrangler.jsonc"), "utf8"));
    await writeFile(resolve(root, "wrangler.jsonc"), JSON.stringify({ ...base, account_id: ACCOUNT }));
    await assert.rejects(run(process.execPath, ["scripts/generate-wrangler-config.mjs"], { cwd: root, env: ENV }), /must not contain environment-specific key: account_id/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("local generator needs no cloud credentials and has no cloud account", async () => {
  const root = await fixture();
  try {
    await run(process.execPath, ["scripts/generate-wrangler-config.mjs", "--local", "--local-installation-id", UUID], { cwd: root, env: {} });
    const config = JSON.parse(await readFile(resolve(root, ".wrangler/deploy.jsonc"), "utf8"));
    assert.equal(config.account_id, undefined);
    assert.equal(config.vars.AUTH_MODE, "disabled");
    assert.equal(config.vars.R2_BOOTSTRAP_NAMESPACE, localR2Namespace(UUID, "sample-fabrication-workflow-local-assets"));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pre-migration guard follows deploy's dist redirect and rejects any physical or database drift", async () => {
  const root = await fixture();
  try {
    await run(process.execPath, ["scripts/generate-wrangler-config.mjs"], { cwd: root, env: ENV });
    const config = JSON.parse(await readFile(resolve(root, ".wrangler/deploy.jsonc"), "utf8"));
    await mkdir(resolve(root, ".wrangler/deploy"), { recursive: true });
    await mkdir(resolve(root, "dist/test-worker"), { recursive: true });
    await writeFile(resolve(root, ".wrangler/deploy/config.json"), JSON.stringify({ configPath: "../../dist/test-worker/wrangler.json" }));
    const built = { ...config, no_bundle: true };
    await writeFile(resolve(root, "dist/test-worker/wrangler.json"), JSON.stringify(built));
    await verifyDeploymentBootstrap(root);
    for (const mutation of [
      { account_id: "b".repeat(32) }, { vars: {} }, { vars: { R2_BOOTSTRAP_NAMESPACE: localR2Namespace(UUID, "test-bucket") } },
      { r2_buckets: [{ binding: "ASSETS", bucket_name: "different" }] },
      { r2_buckets: [{ binding: "ASSETS", bucket_name: "test-bucket", jurisdiction: "eu" }] },
      { d1_databases: [{ ...config.d1_databases[0], database_id: "different" }] }, { name: "other-worker" },
    ]) assert.throws(() => assertDeploymentBootstrapAgreement(config, { ...built, ...mutation }), /do not agree/);
    await writeFile(resolve(root, ".wrangler/deploy/config.json"), JSON.stringify({ configPath: "../deploy.jsonc" }));
    await assert.rejects(verifyDeploymentBootstrap(root), /do not agree/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pre-migration guard admits the exact separately configured recovery database and target", async () => {
  const root = await fixture();
  try {
    await run(process.execPath, ["scripts/generate-wrangler-config.mjs"], { cwd: root, env: {
      ...ENV, DEPLOY_RECOVERY_D1_DATABASE_NAME: "test-recovery",
      DEPLOY_RECOVERY_D1_DATABASE_ID: RECOVERY_UUID, DEPLOY_RECOVERY_TARGET_ID: "recovery-target",
    } });
    const config = JSON.parse(await readFile(resolve(root, ".wrangler/deploy.jsonc"), "utf8"));
    assert.deepEqual(config.d1_databases.map(({ binding }) => binding), ["DB", "RECOVERY_DB"]);
    assert.equal(config.vars.RECOVERY_TARGET_ID, "recovery-target");
    await mkdir(resolve(root, ".wrangler/deploy"), { recursive: true });
    await mkdir(resolve(root, "dist/test-worker"), { recursive: true });
    await writeFile(resolve(root, ".wrangler/deploy/config.json"), JSON.stringify({ configPath: "../../dist/test-worker/wrangler.json" }));
    await writeFile(resolve(root, "dist/test-worker/wrangler.json"), JSON.stringify({ ...config, no_bundle: true }));
    await verifyDeploymentBootstrap(root);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("deployment rehearsal checks the prepared module and detects client and binding drift", async t => {
  const root = await mkdtemp(resolve(tmpdir(), "deployment-build-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const save = (file, bytes) => writeFile(resolve(root, file), bytes);
  for (const dir of [".wrangler/deploy", "dist/worker", "dist/client/assets", "prepared"]) {
    await mkdir(resolve(root, dir), { recursive: true });
  }
  await save("package-lock.json", "{}");
  await save(".wrangler/deploy.jsonc", "private-binding");
  await save(".wrangler/deploy/config.json", JSON.stringify({ configPath: "../../dist/worker/wrangler.json" }));
  const config = checkout => ({
    configPath: resolve(checkout, ".wrangler/deploy.jsonc"), userConfigPath: resolve(checkout, ".wrangler/deploy.jsonc"),
    main: "entry.js", no_bundle: true,
    assets: { directory: "../client", not_found_handling: "single-page-application", run_worker_first: ["/api/*"] },
  });
  const built = "dist/worker/wrangler.json";
  await save(built, JSON.stringify(config(root)));
  await save("dist/worker/entry.js", "worker");
  await save("dist/client/index.html", "index");
  await save("dist/client/assets/chunk.js", "chunk");
  await save("prepared/entry.js", "worker");
  const prepared = resolve(root, "prepared");
  const original = await deploymentFingerprint(root);
  assert.deepEqual(await deploymentFingerprint(root, prepared), original);
  assert.equal(original.clientFiles, 2);
  assert(!JSON.stringify(original).includes("private-binding"));
  const other = await mkdtemp(resolve(tmpdir(), "deployment-second-checkout-"));
  t.after(() => rm(other, { recursive: true, force: true }));
  await cp(root, other, { recursive: true });
  await assert.rejects(deploymentFingerprint(other), /Unexpected Vite/);
  await writeFile(resolve(other, built), JSON.stringify(config(other)));
  assert.deepEqual(await deploymentFingerprint(other), original);
  await writeFile(resolve(other, built), JSON.stringify({ ...config(other), userConfigPath: config(root).userConfigPath }));
  await assert.rejects(deploymentFingerprint(other), /Unexpected Vite/);
  await save("prepared/entry.js", "stale");
  await assert.rejects(deploymentFingerprint(root, prepared), /different Worker bytes/);
  await save("dist/client/assets/chunk.js", "other");
  const changed = await deploymentFingerprint(root);
  assert.notEqual(changed.clientSha256, original.clientSha256);
  assert.notEqual(changed.buildSha256, original.buildSha256);
  await save(".wrangler/deploy.jsonc", "other-binding");
  assert.notEqual((await deploymentFingerprint(root)).buildSha256, changed.buildSha256);
});

test("recovery generator rejects partial settings and source aliases without provisioning", async () => {
  const root = await fixture();
  try {
    const recovery = { DEPLOY_RECOVERY_D1_DATABASE_NAME: "test-recovery",
      DEPLOY_RECOVERY_D1_DATABASE_ID: RECOVERY_UUID, DEPLOY_RECOVERY_TARGET_ID: "recovery-target" };
    for (const mutation of [
      { DEPLOY_RECOVERY_D1_DATABASE_NAME: undefined },
      { DEPLOY_RECOVERY_D1_DATABASE_ID: undefined },
      { DEPLOY_RECOVERY_TARGET_ID: undefined },
      { DEPLOY_RECOVERY_D1_DATABASE_ID: UUID },
      { DEPLOY_RECOVERY_D1_DATABASE_ID: UUID.toUpperCase() },
      { DEPLOY_RECOVERY_D1_DATABASE_NAME: ENV.DEPLOY_D1_DATABASE_NAME },
      { DEPLOY_RECOVERY_TARGET_ID: "private/name" },
    ]) await assert.rejects(run(process.execPath, ["scripts/generate-wrangler-config.mjs"], {
      cwd: root, env: { ...ENV, ...recovery, ...mutation },
    }), /Missing required Cloudflare Build Variable|Recovery database must be separate|Recovery target ID must contain/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("recovery bootstrap rejects target, source, account and namespace drift before migration", () => {
  const source = { binding: "DB", database_id: UUID, database_name: "test-database" };
  const target = { binding: "RECOVERY_DB", database_id: RECOVERY_UUID, database_name: "test-recovery" };
  const vars = { R2_BOOTSTRAP_NAMESPACE: cloudflareR2Namespace(ACCOUNT, "test-bucket"), RECOVERY_TARGET_ID: "recovery-target" };
  const config = { account_id: ACCOUNT, name: "test-worker", vars,
    r2_buckets: [{ binding: "ASSETS", bucket_name: "test-bucket" }], d1_databases: [source, target] };
  // Binding order is incidental; the named primary and target identities are not.
  assert.doesNotThrow(() => assertDeploymentBootstrapAgreement(config, { ...config, d1_databases: [target, source] }));
  for (const mutation of [
    { d1_databases: [source, { ...target, database_id: "b7928e23-f9f4-49f2-b098-e9a5cab2a53f" }] },
    { d1_databases: [source, { ...target, database_name: "another-target" }] },
    { vars: { ...vars, RECOVERY_TARGET_ID: "another-target" } },
    { d1_databases: [{ ...source, database_id: "b7928e23-f9f4-49f2-b098-e9a5cab2a53f" }, target] },
    { d1_databases: [{ ...source, database_name: "another-source" }, target] },
    { account_id: "b".repeat(32) }, { name: "another-worker" },
    { r2_buckets: [{ binding: "ASSETS", bucket_name: "another-bucket" }] },
    { vars: { ...vars, R2_BOOTSTRAP_NAMESPACE: cloudflareR2Namespace(ACCOUNT, "another-bucket") } },
    { d1_databases: [source], vars: { R2_BOOTSTRAP_NAMESPACE: vars.R2_BOOTSTRAP_NAMESPACE } },
  ]) {
    assert.throws(() => assertDeploymentBootstrapAgreement(config, { ...config, ...mutation }), /do not agree/);
    assert.throws(() => assertDeploymentBootstrapAgreement({ ...config, ...mutation }, config), /do not agree/);
  }
});

test("recovery bootstrap rejects aliased, incomplete or unreviewed bindings even when both configs match", () => {
  const source = { binding: "DB", database_id: UUID, database_name: "test-database" };
  const target = { binding: "RECOVERY_DB", database_id: RECOVERY_UUID, database_name: "test-recovery" };
  const vars = { R2_BOOTSTRAP_NAMESPACE: cloudflareR2Namespace(ACCOUNT, "test-bucket"), RECOVERY_TARGET_ID: "recovery-target" };
  const config = { account_id: ACCOUNT, name: "test-worker", vars,
    r2_buckets: [{ binding: "ASSETS", bucket_name: "test-bucket" }], d1_databases: [source, target] };
  const invalid = [
    { d1_databases: [source, { ...target, database_id: UUID }] },
    { d1_databases: [source, { ...target, database_id: UUID.toUpperCase() }] },
    { d1_databases: [source, { ...target, database_name: source.database_name }] },
    { d1_databases: [source, source] }, { d1_databases: [target, target] },
    { d1_databases: [source, { ...target, binding: "OTHER_DB" }] },
    { d1_databases: [source, target, { ...target, binding: "OTHER_DB" }] },
    { d1_databases: [target] }, { d1_databases: [source] }, { d1_databases: [] },
    { d1_databases: null }, { d1_databases: [null, target] },
    { d1_databases: [source, { ...target, database_id: "unknown" }] },
    { d1_databases: [{ ...source, database_id: "unknown" }, target] },
    { d1_databases: [{ ...source, database_name: "" }, target] },
    { d1_databases: [source, { ...target, database_name: "" }] },
    { d1_databases: [source, { ...target, database_name: " private-name " }] },
    { d1_databases: [source, { ...target, database_name: "private\0name" }] },
    { d1_databases: [source, { ...target, preview_database_id: UUID }] },
    { d1_databases: [{ ...source, remote: true }, target] },
    ...[undefined, null, "", " target ", "private/name", "x".repeat(129), 42]
      .map(RECOVERY_TARGET_ID => ({ vars: { ...vars, RECOVERY_TARGET_ID } })),
  ];
  for (const mutation of invalid) {
    const malformed = { ...config, ...mutation };
    assert.throws(() => assertDeploymentBootstrapAgreement(malformed, malformed), error =>
      error.message === "Built Worker and migration deployment identities do not agree" && error.cause === undefined);
  }
});
