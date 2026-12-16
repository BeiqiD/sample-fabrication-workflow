// Run before the release smokes and again on Wrangler's fresh --dry-run
// output. Only checksums, counts and the source commit leave the runner.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { hash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { productionWorkerBuild } from "../../production-worker-artifact.mjs";

// Vite writes this checkout's absolute path into two fields. Verify both
// before making them relative. A copied or redirected configuration must fail.
function portableConfig(root, bytes) {
  const config = JSON.parse(bytes);
  const generated = ".wrangler/deploy.jsonc";
  for (const key of ["configPath", "userConfigPath"]) {
    assert.equal(config[key], resolve(root, generated), "Unexpected Vite deployment configuration path");
    config[key] = generated;
  }
  return JSON.stringify(config);
}

export async function deploymentFingerprint(root, output) {
  const { configPath, artifact: { scriptPath, assets } } = await productionWorkerBuild(root);
  const sha256 = bytes => hash("sha256", bytes);
  const files = new Map();
  const inputs = [".wrangler/deploy/config.json", ".wrangler/deploy.jsonc", "package-lock.json"];
  for (const entry of await readdir(resolve(root, "dist"), { recursive: true, withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    assert(entry.isFile(), "Expected regular files in the deployment build");
    inputs.push(relative(root, join(entry.parentPath, entry.name)));
  }
  for (const name of inputs.sort()) {
    const path = resolve(root, name);
    const bytes = await readFile(path);
    files.set(name, sha256(path === configPath ? portableConfig(root, bytes) : bytes));
  }
  assert(files.has(relative(root, configPath)), "Missing built Worker configuration");

  const worker = relative(root, scriptPath);
  const workerSha256 = files.get(worker);
  const clientRoot = relative(root, assets.directory) + sep;
  const client = [...files].filter(([name]) => name.startsWith(clientRoot));
  assert(worker.startsWith("dist" + sep) && workerSha256, "Worker entry must be in dist");
  assert(files.has(join(clientRoot, "index.html")), "Client index must be in dist");
  if (output !== undefined) {
    assert(output, "Provide the directory produced by Wrangler --dry-run --outdir");
    const prepared = await readFile(resolve(output, basename(scriptPath)));
    assert.equal(sha256(prepared), workerSha256, "Wrangler prepared different Worker bytes");
  }
  return {
    workerSha256,
    clientFiles: client.length,
    clientSha256: sha256(JSON.stringify(client)),
    lockfileSha256: files.get("package-lock.json"),
    buildSha256: sha256(JSON.stringify([...files])),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const build = await deploymentFingerprint(process.cwd(), process.argv[2]);
  console.log(JSON.stringify({ commit, ...build }, null, 2));
}
