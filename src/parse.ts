import { HarError } from "./errors.js";
import type { HarEntry, HarFile, HarLog, HarTiming } from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

/** HAR timings use -1 for "not applicable" (e.g. no DNS lookup on a reused
 *  connection). Normalise those to 0 so aggregation never goes negative. */
function normaliseTimings(raw: unknown): HarTiming {
  const t = isRecord(raw) ? raw : {};
  const phase = (name: string): number => {
    const v = asNumber(t[name], -1);
    return v < 0 ? 0 : v;
  };
  return {
    blocked: phase("blocked"),
    dns: phase("dns"),
    connect: phase("connect"),
    send: phase("send"),
    wait: phase("wait"),
    receive: phase("receive"),
    ssl: phase("ssl"),
  };
}

function normaliseEntry(raw: unknown, index: number): HarEntry {
  if (!isRecord(raw)) {
    throw new HarError(`log.entries[${index}] is not an object`);
  }
  const request = isRecord(raw.request) ? raw.request : {};
  const response = isRecord(raw.response) ? raw.response : {};
  const content = isRecord(response.content) ? response.content : {};
  return {
    startedDateTime: asString(raw.startedDateTime, ""),
    time: Math.max(0, asNumber(raw.time, 0)),
    request: {
      method: asString(request.method, "GET").toUpperCase(),
      url: asString(request.url, ""),
      httpVersion: asString(request.httpVersion, ""),
      headersSize: asNumber(request.headersSize, -1),
      bodySize: asNumber(request.bodySize, -1),
    },
    response: {
      status: asNumber(response.status, 0),
      statusText: asString(response.statusText, ""),
      httpVersion: asString(response.httpVersion, ""),
      headersSize: asNumber(response.headersSize, -1),
      bodySize: asNumber(response.bodySize, -1),
      content: {
        size: Math.max(0, asNumber(content.size, 0)),
        mimeType: asString(content.mimeType, "application/octet-stream"),
      },
    },
    timings: normaliseTimings(raw.timings),
  };
}

/**
 * Parse and validate a HAR document. The shape checks are strict where the
 * spec is strict (top-level `log` object, `entries` array) and forgiving
 * where real-world exporters are sloppy (missing optional fields, `-1`
 * timings, absent `pages`). Throws {@link HarError} with a precise message
 * on malformed input.
 */
export function parseHar(text: string): HarFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new HarError(`not valid JSON: ${reason}`);
  }
  if (!isRecord(data)) {
    throw new HarError("top-level value must be an object with a \"log\" key");
  }
  if (!isRecord(data.log)) {
    throw new HarError("missing or invalid \"log\" object");
  }
  const log = data.log;
  if (typeof log.version !== "string" || log.version.length === 0) {
    throw new HarError("log.version must be a non-empty string (expected \"1.2\")");
  }
  if (!Array.isArray(log.entries)) {
    throw new HarError("log.entries must be an array");
  }
  const creator = isRecord(log.creator) ? log.creator : {};
  const pages = Array.isArray(log.pages)
    ? log.pages.filter(isRecord).map((p) => ({
        startedDateTime: asString(p.startedDateTime, ""),
        id: asString(p.id, ""),
        title: asString(p.title, ""),
      }))
    : [];
  const entries = log.entries.map((entry, i) => normaliseEntry(entry, i));
  const harLog: HarLog = {
    version: log.version,
    creator: {
      name: asString(creator.name, ""),
      version: asString(creator.version, ""),
    },
    pages,
    entries,
  };
  return { log: harLog };
}
