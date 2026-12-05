import test from "node:test";
import assert from "node:assert/strict";
import { formatBytes, renderCheck, renderSummary, renderTable } from "../src/format.js";
import { summarize, timingMismatches } from "../src/analyze.js";
import { makeEntry, sampleHar } from "./fixtures.js";

test("formatBytes scales through B/KB/MB", () => {
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(2 * 1024 * 1024), "2.0 MB");
  assert.equal(formatBytes(48000), "46.9 KB");
});

test("renderTable aligns columns and draws a separator", () => {
  const out = renderTable(["Name", "N"], [["a", "1"], ["longer", "22"]]);
  const lines = out.split("\n");
  assert.equal(lines[0], "Name    N");
  assert.equal(lines[1], "------  --");
  assert.equal(lines[2], "a       1");
  assert.equal(lines[3], "longer  22");
});

test("renderSummary reports the headline numbers", () => {
  const out = renderSummary(summarize(sampleHar().log));
  assert.match(out, /Requests: 6/);
  assert.match(out, /Total time: 2395 ms/);
  assert.match(out, /Total transferred: 69\.6 KB/);
  assert.match(out, /200: 4/);
  assert.match(out, /example\.com/);
  assert.match(out, /api\.example\.org\/v1\/users/);
});

test("renderCheck reports OK when everything reconciles", () => {
  const out = renderCheck(timingMismatches(sampleHar().log.entries), 6);
  assert.match(out, /OK: all 6 entries reconcile/);
});

test("renderCheck lists mismatched entries", () => {
  const bad = makeEntry({
    url: "https://b.example/",
    time: 500,
    timings: { blocked: 5, dns: 10, connect: 15, send: 1, wait: 60, receive: 9, ssl: 0 },
  });
  const out = renderCheck(timingMismatches([bad]), 1);
  assert.match(out, /1 of 1 entries do not reconcile/);
  assert.match(out, /\+400 ms/);
  assert.match(out, /b\.example/);
});
