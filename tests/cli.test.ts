import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { sampleHar } from "./fixtures.js";

const execFileAsync = promisify(execFile);
const CLI = new URL("../src/cli.js", import.meta.url).pathname;

async function runCli(args: string[], harText: string): Promise<{ stdout: string; stderr: string; code: number }> {
  const dir = await mkdtemp(join(tmpdir(), "harlens-cli-"));
  try {
    const file = join(dir, "sample.har");
    await writeFile(file, harText);
    // CLI shape is: harlens <command> <file.har> [options]
    const command = args[0] ?? "";
    const argv: string[] = [CLI, command, file, ...args.slice(1)];
    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, argv);
      return { stdout, stderr, code: 0 };
    } catch (err) {
      const e = err as { stdout?: string; stderr?: string; code?: number };
      return { stdout: e.stdout ?? "", stderr: e.stderr ?? "", code: e.code ?? 1 };
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const harText = JSON.stringify(sampleHar());

test("summary prints headline numbers", async () => {
  const { stdout, code } = await runCli(["summary"], harText);
  assert.equal(code, 0);
  assert.match(stdout, /Requests: 6/);
  assert.match(stdout, /Total transferred: 69\.6 KB/);
});

test("summary --json prints a parseable object", async () => {
  const { stdout, code } = await runCli(["summary", "--json"], harText);
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.entries, 6);
  assert.equal(parsed.statusBreakdown["500"], 1);
});

test("slowest --top 2 lists only the two slowest", async () => {
  const { stdout, code } = await runCli(["slowest", "--top", "2"], harText);
  assert.equal(code, 0);
  assert.match(stdout, /api\.example\.org/);
  assert.match(stdout, /cdn\.example\.net\/app\.js/);
  assert.doesNotMatch(stdout, /style\.css/);
});

test("errors lists only 4xx/5xx entries", async () => {
  const { stdout, code } = await runCli(["errors"], harText);
  assert.equal(code, 0);
  assert.match(stdout, /500 Internal Server Error/);
  assert.match(stdout, /404 Not Found/);
  assert.doesNotMatch(stdout, /app\.js/);
});

test("domains --json reports per-domain stats", async () => {
  const { stdout, code } = await runCli(["domains", "--json"], harText);
  assert.equal(code, 0);
  const parsed = JSON.parse(stdout);
  const example = parsed.find((d: { domain: string }) => d.domain === "example.com");
  assert.equal(example.requests, 3);
});

test("check exits 0 on a reconciling file", async () => {
  const { stdout, code } = await runCli(["check"], harText);
  assert.equal(code, 0);
  assert.match(stdout, /OK: all 6 entries reconcile/);
});

test("check exits 2 and lists the mismatch", async () => {
  const broken = sampleHar();
  broken.log.entries[0]!.time = 999;
  const { stdout, code } = await runCli(["check"], JSON.stringify(broken));
  assert.equal(code, 2);
  assert.match(stdout, /1 of 6 entries do not reconcile/);
});

test("export --format csv writes a header and one row per entry", async () => {
  const { stdout, code } = await runCli(["export", "--format", "csv"], harText);
  assert.equal(code, 0);
  const lines = stdout.trimEnd().split("\n");
  assert.equal(lines.length, 7);
  assert.match(lines[0]!, /^started,method,url,domain,status,mime,bytes,timeMs/);
});

test("filters apply: --domain narrows summary", async () => {
  const { stdout, code } = await runCli(["summary", "--domain", "cdn.example.net"], harText);
  assert.equal(code, 0);
  assert.match(stdout, /Requests: 2/);
});

test("invalid HAR exits 2 with a clear message", async () => {
  const { stderr, code } = await runCli(["summary"], "{not json");
  assert.equal(code, 2);
  assert.match(stderr, /not valid JSON/);
});

test("unknown command exits 1", async () => {
  const { stderr, code } = await runCli(["bogus"], harText);
  assert.equal(code, 1);
  assert.match(stderr, /unknown command/);
});

test("missing file exits 2", async () => {
  const { stderr, code } = await (async () => {
    try {
      await execFileAsync(process.execPath, [CLI, "summary", "/nonexistent/missing.har"]);
      return { stderr: "", code: 0 };
    } catch (err) {
      const e = err as { stderr?: string; code?: number };
      return { stderr: e.stderr ?? "", code: e.code ?? 1 };
    }
  })();
  assert.equal(code, 2);
  assert.match(stderr, /cannot read/);
});
