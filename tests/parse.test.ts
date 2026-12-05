import test from "node:test";
import assert from "node:assert/strict";
import { parseHar } from "../src/parse.js";
import { HarError } from "../src/errors.js";
import { sampleHar } from "./fixtures.js";

test("parses a well-formed HAR document", () => {
  const har = parseHar(JSON.stringify(sampleHar()));
  assert.equal(har.log.version, "1.2");
  assert.equal(har.log.entries.length, 6);
  assert.equal(har.log.pages.length, 1);
  assert.equal(har.log.creator.name, "WebInspector");
});

test("rejects text that is not JSON", () => {
  assert.throws(() => parseHar("{not json"), HarError);
});

test("rejects a top-level array", () => {
  assert.throws(() => parseHar("[]"), /top-level value must be an object/);
});

test("rejects a missing log object", () => {
  assert.throws(() => parseHar(JSON.stringify({ foo: 1 })), /missing or invalid "log"/);
});

test("rejects a missing version", () => {
  assert.throws(
    () => parseHar(JSON.stringify({ log: { entries: [] } })),
    /log\.version must be a non-empty string/,
  );
});

test("rejects entries that are not an array", () => {
  assert.throws(
    () => parseHar(JSON.stringify({ log: { version: "1.2", entries: {} } })),
    /log\.entries must be an array/,
  );
});

test("rejects a non-object entry with its index in the message", () => {
  assert.throws(
    () => parseHar(JSON.stringify({ log: { version: "1.2", entries: ["oops"] } })),
    /log\.entries\[0\] is not an object/,
  );
});

test("normalises -1 timings to 0 (HAR 'not applicable' marker)", () => {
  const har = parseHar(
    JSON.stringify({
      log: {
        version: "1.2",
        entries: [
          {
            startedDateTime: "2026-12-05T10:00:00.000Z",
            time: 50,
            request: { method: "GET", url: "https://example.com/" },
            response: { status: 200, content: { size: 10, mimeType: "text/html" } },
            timings: { blocked: -1, dns: -1, connect: -1, send: 0, wait: 50, receive: 0, ssl: -1 },
          },
        ],
      },
    }),
  );
  const timings = har.log.entries[0]?.timings;
  assert.deepEqual(timings, {
    blocked: 0,
    dns: 0,
    connect: 0,
    send: 0,
    wait: 50,
    receive: 0,
    ssl: 0,
  });
});

test("fills in defaults for missing optional fields", () => {
  const har = parseHar(
    JSON.stringify({ log: { version: "1.2", entries: [{}] } }),
  );
  const entry = har.log.entries[0];
  assert.ok(entry);
  assert.equal(entry.request.method, "GET");
  assert.equal(entry.response.status, 0);
  assert.equal(entry.time, 0);
  assert.equal(har.log.pages.length, 0);
});

test("clamps negative entry times to 0", () => {
  const har = parseHar(
    JSON.stringify({ log: { version: "1.2", entries: [{ time: -5 }] } }),
  );
  assert.equal(har.log.entries[0]?.time, 0);
});
