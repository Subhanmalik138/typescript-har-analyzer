import test from "node:test";
import assert from "node:assert/strict";
import {
  baseMime,
  domainStats,
  errorEntries,
  hostnameOf,
  percentile,
  slowestRequests,
  summarize,
  timingMismatches,
  timingStats,
} from "../src/analyze.js";
import { makeEntry, sampleHar } from "./fixtures.js";

test("percentile uses nearest-rank on a sorted copy", () => {
  assert.equal(percentile([10, 20, 30, 40], 50), 20);
  assert.equal(percentile([10, 20, 30, 40], 100), 40);
  assert.equal(percentile([10, 20, 30, 40], 1), 10);
  assert.equal(percentile([], 50), 0);
});

test("percentile does not mutate the input", () => {
  const values = [40, 10, 30, 20];
  percentile(values, 50);
  assert.deepEqual(values, [40, 10, 30, 20]);
});

test("hostnameOf lower-cases and returns '' for invalid URLs", () => {
  assert.equal(hostnameOf("https://Example.COM/path?q=1"), "example.com");
  assert.equal(hostnameOf("not a url"), "");
});

test("baseMime strips parameters and lower-cases", () => {
  assert.equal(baseMime("text/html; charset=utf-8"), "text/html");
  assert.equal(baseMime("Application/JSON"), "application/json");
});

test("summarize counts pages, requests, bytes and total time", () => {
  const s = summarize(sampleHar().log);
  assert.equal(s.pages, 1);
  assert.equal(s.entries, 6);
  assert.equal(s.totalTimeMs, 320 + 80 + 540 + 210 + 45 + 1200);
  assert.equal(s.totalBytes, 5200 + 2400 + 48000 + 15200 + 180 + 320);
  assert.equal(s.firstRequest, "2026-12-05T10:00:00.000Z");
});

test("summarize breaks down statuses and MIME types", () => {
  const s = summarize(sampleHar().log);
  assert.deepEqual(s.statusBreakdown, { "200": 4, "404": 1, "500": 1 });
  assert.equal(s.mimeBreakdown["text/html"], 2);
  assert.equal(s.mimeBreakdown["application/javascript"], 1);
  assert.equal(s.mimeBreakdown["image/png"], 1);
});

test("summarize ranks domains by request count", () => {
  const s = summarize(sampleHar().log);
  assert.equal(s.topDomains[0]?.domain, "example.com");
  assert.equal(s.topDomains[0]?.requests, 3);
  assert.equal(s.topDomains[0]?.bytes, 5200 + 2400 + 180);
  assert.equal(s.topDomains[1]?.domain, "cdn.example.net");
  assert.equal(s.topDomains[2]?.domain, "api.example.org");
});

test("summarize includes the slowest requests", () => {
  const s = summarize(sampleHar().log, 2);
  assert.equal(s.slowest.length, 2);
  assert.equal(s.slowest[0]?.request.url, "https://api.example.org/v1/users");
  assert.equal(s.slowest[1]?.request.url, "https://cdn.example.net/app.js");
});

test("summarize handles an empty log", () => {
  const s = summarize({ version: "1.2", creator: { name: "", version: "" }, pages: [], entries: [] });
  assert.equal(s.entries, 0);
  assert.equal(s.totalTimeMs, 0);
  assert.equal(s.totalBytes, 0);
  assert.deepEqual(s.topDomains, []);
  assert.deepEqual(s.slowest, []);
});

test("slowestRequests orders slowest first and is stable on ties", () => {
  const a = makeEntry({ url: "https://a.example/", time: 100 });
  const b = makeEntry({ url: "https://b.example/", time: 100 });
  const c = makeEntry({ url: "https://c.example/", time: 300 });
  const out = slowestRequests([a, b, c], 3);
  assert.deepEqual(out.map((e) => e.request.url), [
    "https://c.example/",
    "https://a.example/",
    "https://b.example/",
  ]);
});

test("domainStats computes average time per domain", () => {
  const stats = domainStats(sampleHar().log.entries);
  const example = stats.find((d) => d.domain === "example.com");
  assert.ok(example);
  assert.equal(example.requests, 3);
  assert.equal(example.avgTimeMs, Math.round(((320 + 80 + 45) / 3) * 10) / 10);
});

test("errorEntries keeps only 4xx/5xx, worst status first", () => {
  const errors = errorEntries(sampleHar().log.entries);
  assert.equal(errors.length, 2);
  assert.equal(errors[0]?.response.status, 500);
  assert.equal(errors[1]?.response.status, 404);
});

test("timingStats aggregates each phase", () => {
  const stats = timingStats(sampleHar().log.entries);
  const wait = stats.find((p) => p.phase === "wait");
  assert.ok(wait);
  assert.equal(wait.totalMs, 232 + 70 + 405 + 180 + 40 + 1080);
  assert.equal(wait.maxMs, 1080);
  const dns = stats.find((p) => p.phase === "dns");
  assert.ok(dns);
  assert.equal(dns.totalMs, 12 + 0 + 20 + 0 + 0 + 15);
  assert.equal(stats.length, 7);
});

test("timingMismatches flags entries whose phases do not add up", () => {
  const good = makeEntry({
    url: "https://a.example/",
    time: 100,
    timings: { blocked: 5, dns: 10, connect: 15, send: 1, wait: 60, receive: 9, ssl: 0 },
  });
  const bad = makeEntry({
    url: "https://b.example/",
    time: 500,
    timings: { blocked: 5, dns: 10, connect: 15, send: 1, wait: 60, receive: 9, ssl: 0 },
  });
  const mismatches = timingMismatches([good, bad]);
  assert.equal(mismatches.length, 1);
  assert.equal(mismatches[0]?.entry.request.url, "https://b.example/");
  assert.equal(mismatches[0]?.deltaMs, 400);
});

test("timingMismatches tolerates 1 ms of rounding", () => {
  const entry = makeEntry({
    url: "https://a.example/",
    time: 101,
    timings: { blocked: 5, dns: 10, connect: 15, send: 1, wait: 60, receive: 9, ssl: 0 },
  });
  assert.equal(timingMismatches([entry]).length, 0);
});
