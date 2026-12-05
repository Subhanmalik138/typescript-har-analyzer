import test from "node:test";
import assert from "node:assert/strict";
import { csvEscape, entriesToCsv, entriesToJson, flattenEntry } from "../src/export.js";
import { makeEntry, sampleHar } from "./fixtures.js";

test("flattenEntry exposes every field the reports need", () => {
  const flat = flattenEntry(sampleHar().log.entries[5]!);
  assert.equal(flat.domain, "api.example.org");
  assert.equal(flat.method, "POST");
  assert.equal(flat.status, 500);
  assert.equal(flat.bytes, 320);
  assert.equal(flat.timeMs, 1200);
  assert.equal(flat.waitMs, 1080);
  assert.equal(flat.sslMs, 20);
});

test("csvEscape quotes only when required", () => {
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape("has,comma"), '"has,comma"');
  assert.equal(csvEscape('has"quote'), '"has""quote"');
  assert.equal(csvEscape("has\nnewline"), '"has\nnewline"');
  assert.equal(csvEscape(42), "42");
});

test("entriesToCsv writes a header row plus one row per entry", () => {
  const csv = entriesToCsv(sampleHar().log.entries);
  const lines = csv.trimEnd().split("\n");
  assert.equal(lines.length, 7);
  assert.equal(
    lines[0],
    "started,method,url,domain,status,mime,bytes,timeMs,blockedMs,dnsMs,connectMs,sslMs,sendMs,waitMs,receiveMs",
  );
  assert.ok(
    lines[1]?.includes("https://example.com/,example.com,200,text/html; charset=utf-8,5200,320"),
  );
});

test("entriesToCsv quotes URLs containing commas", () => {
  const entry = makeEntry({ url: "https://example.com/search?q=a,b" });
  const csv = entriesToCsv([entry]);
  assert.ok(csv.includes('"https://example.com/search?q=a,b"'));
});

test("entriesToJson produces parseable flattened JSON", () => {
  const parsed = JSON.parse(entriesToJson(sampleHar().log.entries));
  assert.equal(parsed.length, 6);
  assert.equal(parsed[0].domain, "example.com");
  assert.equal(parsed[5].status, 500);
});
