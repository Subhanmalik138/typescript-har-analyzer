import type { HarEntry } from "./types.js";
import { hostnameOf } from "./analyze.js";

export interface FlatEntry {
  started: string;
  method: string;
  url: string;
  domain: string;
  status: number;
  mime: string;
  bytes: number;
  timeMs: number;
  blockedMs: number;
  dnsMs: number;
  connectMs: number;
  sslMs: number;
  sendMs: number;
  waitMs: number;
  receiveMs: number;
}

export function flattenEntry(entry: HarEntry): FlatEntry {
  return {
    started: entry.startedDateTime,
    method: entry.request.method,
    url: entry.request.url,
    domain: hostnameOf(entry.request.url),
    status: entry.response.status,
    mime: entry.response.content.mimeType,
    bytes: entry.response.content.size,
    timeMs: entry.time,
    blockedMs: entry.timings.blocked,
    dnsMs: entry.timings.dns,
    connectMs: entry.timings.connect,
    sslMs: entry.timings.ssl,
    sendMs: entry.timings.send,
    waitMs: entry.timings.wait,
    receiveMs: entry.timings.receive,
  };
}

const CSV_COLUMNS: (keyof FlatEntry)[] = [
  "started",
  "method",
  "url",
  "domain",
  "status",
  "mime",
  "bytes",
  "timeMs",
  "blockedMs",
  "dnsMs",
  "connectMs",
  "sslMs",
  "sendMs",
  "waitMs",
  "receiveMs",
];

/** RFC 4180 quoting: quote when the value contains a comma, quote or newline. */
export function csvEscape(value: string | number): string {
  const text = String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function entriesToCsv(entries: HarEntry[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const entry of entries) {
    const flat = flattenEntry(entry);
    lines.push(CSV_COLUMNS.map((col) => csvEscape(flat[col])).join(","));
  }
  return lines.join("\n") + "\n";
}

export function entriesToJson(entries: HarEntry[]): string {
  return JSON.stringify(entries.map(flattenEntry), null, 2) + "\n";
}
