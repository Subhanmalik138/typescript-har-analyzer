import test from "node:test";
import assert from "node:assert/strict";
import { filterEntries } from "../src/filter.js";
import { sampleHar } from "./fixtures.js";

const entries = () => sampleHar().log.entries;

test("no filter returns every entry", () => {
  assert.equal(filterEntries(entries(), {}).length, 6);
});

test("domain matches a case-insensitive hostname substring", () => {
  const out = filterEntries(entries(), { domain: "CDN.Example" });
  assert.equal(out.length, 2);
  assert.ok(out.every((e) => e.request.url.includes("cdn.example.net")));
});

test("status matches an exact code", () => {
  const out = filterEntries(entries(), { status: "404" });
  assert.equal(out.length, 1);
  assert.equal(out[0]?.response.status, 404);
});

test("status matches a class like 5xx", () => {
  const out = filterEntries(entries(), { status: "5xx" });
  assert.equal(out.length, 1);
  assert.equal(out[0]?.response.status, 500);
});

test("status class 2xx matches all successful entries", () => {
  assert.equal(filterEntries(entries(), { status: "2xx" }).length, 4);
});

test("method matches case-insensitively", () => {
  const out = filterEntries(entries(), { method: "post" });
  assert.equal(out.length, 1);
  assert.equal(out[0]?.request.url, "https://api.example.org/v1/users");
});

test("min-time keeps only slow entries", () => {
  const out = filterEntries(entries(), { minTimeMs: 500 });
  assert.deepEqual(
    out.map((e) => e.request.url),
    ["https://cdn.example.net/app.js", "https://api.example.org/v1/users"],
  );
});

test("urlContains matches a case-insensitive URL substring", () => {
  const out = filterEntries(entries(), { urlContains: "EXAMPLE.COM" });
  assert.equal(out.length, 3);
});

test("filters combine with AND", () => {
  const out = filterEntries(entries(), { domain: "example.com", status: "2xx" });
  assert.equal(out.length, 2);
});
