import type { HarEntry, HarLog, HarTiming, TimingPhase } from "./types.js";
import { TIMING_PHASES } from "./types.js";

/** Nearest-rank percentile over a sorted-ascending copy of `values`. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.max(0, Math.min(rank, sorted.length) - 1)] ?? 0;
}

export function sum(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0);
}

export function mean(values: number[]): number {
  return values.length === 0 ? 0 : sum(values) / values.length;
}

export function max(values: number[]): number {
  return values.length === 0 ? 0 : Math.max(...values);
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Hostname of a URL, lower-cased; "" when the URL does not parse. */
export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** MIME type without parameters (`text/html; charset=utf-8` -> `text/html`). */
export function baseMime(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? mimeType;
}

/** "4xx" / "5xx" class of a status code, or the exact code as a string. */
export function statusClass(status: number): string {
  return `${Math.floor(status / 100)}xx`;
}

export interface Summary {
  pages: number;
  entries: number;
  totalTimeMs: number;
  totalBytes: number;
  firstRequest: string;
  lastRequest: string;
  statusBreakdown: Record<string, number>;
  mimeBreakdown: Record<string, number>;
  topDomains: DomainStats[];
  slowest: HarEntry[];
}

export interface DomainStats {
  domain: string;
  requests: number;
  bytes: number;
  totalTimeMs: number;
  avgTimeMs: number;
}

export interface PhaseStats {
  phase: TimingPhase;
  totalMs: number;
  avgMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export function summarize(log: HarLog, slowestTop = 5): Summary {
  const entries = log.entries;
  const times = entries.map((e) => e.time);
  const statusBreakdown: Record<string, number> = {};
  const mimeBreakdown: Record<string, number> = {};
  const byDomain = new Map<string, { requests: number; bytes: number; totalTimeMs: number }>();

  for (const entry of entries) {
    const statusKey = String(entry.response.status);
    statusBreakdown[statusKey] = (statusBreakdown[statusKey] ?? 0) + 1;
    const mime = baseMime(entry.response.content.mimeType);
    mimeBreakdown[mime] = (mimeBreakdown[mime] ?? 0) + 1;
    const domain = hostnameOf(entry.request.url) || "(unknown)";
    const bucket = byDomain.get(domain) ?? { requests: 0, bytes: 0, totalTimeMs: 0 };
    bucket.requests += 1;
    bucket.bytes += entry.response.content.size;
    bucket.totalTimeMs += entry.time;
    byDomain.set(domain, bucket);
  }

  const topDomains: DomainStats[] = [...byDomain.entries()]
    .map(([domain, b]) => ({
      domain,
      requests: b.requests,
      bytes: b.bytes,
      totalTimeMs: round1(b.totalTimeMs),
      avgTimeMs: round1(b.totalTimeMs / b.requests),
    }))
    .sort((a, b) => b.requests - a.requests || b.bytes - a.bytes)
    .slice(0, 10);

  const started = entries
    .map((e) => e.startedDateTime)
    .filter((s) => s.length > 0)
    .sort();

  return {
    pages: log.pages.length,
    entries: entries.length,
    totalTimeMs: round1(sum(times)),
    totalBytes: entries.reduce((acc, e) => acc + e.response.content.size, 0),
    firstRequest: started[0] ?? "",
    lastRequest: started[started.length - 1] ?? "",
    statusBreakdown,
    mimeBreakdown,
    topDomains,
    slowest: slowestRequests(entries, slowestTop),
  };
}

/** The N slowest entries, slowest first. Stable: ties keep file order. */
export function slowestRequests(entries: HarEntry[], top = 10): HarEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.time - a.entry.time || a.index - b.index)
    .slice(0, top)
    .map(({ entry }) => entry);
}

export function domainStats(entries: HarEntry[]): DomainStats[] {
  const byDomain = new Map<string, { requests: number; bytes: number; totalTimeMs: number }>();
  for (const entry of entries) {
    const domain = hostnameOf(entry.request.url) || "(unknown)";
    const bucket = byDomain.get(domain) ?? { requests: 0, bytes: 0, totalTimeMs: 0 };
    bucket.requests += 1;
    bucket.bytes += entry.response.content.size;
    bucket.totalTimeMs += entry.time;
    byDomain.set(domain, bucket);
  }
  return [...byDomain.entries()]
    .map(([domain, b]) => ({
      domain,
      requests: b.requests,
      bytes: b.bytes,
      totalTimeMs: round1(b.totalTimeMs),
      avgTimeMs: round1(b.totalTimeMs / b.requests),
    }))
    .sort((a, b) => b.requests - a.requests || b.bytes - a.bytes);
}

/** Entries whose status is 400–599, worst status first, then slowest first. */
export function errorEntries(entries: HarEntry[]): HarEntry[] {
  return entries
    .filter((e) => e.response.status >= 400)
    .sort((a, b) => b.response.status - a.response.status || b.time - a.time);
}

/** Per-phase aggregate timing statistics across all entries. */
export function timingStats(entries: HarEntry[]): PhaseStats[] {
  return TIMING_PHASES.map((phase) => {
    const values = entries.map((e) => e.timings[phase] as number);
    return {
      phase,
      totalMs: round1(sum(values)),
      avgMs: round1(mean(values)),
      p50Ms: round1(percentile(values, 50)),
      p95Ms: round1(percentile(values, 95)),
      maxMs: round1(max(values)),
    };
  });
}

/** Reconciles each entry's `time` against the sum of its timing phases.
 *  Returns entries where the two disagree by more than `toleranceMs`
 *  (HAR exporters often round, so a small tolerance is expected). */
export function timingMismatches(
  entries: HarEntry[],
  toleranceMs = 1,
): { entry: HarEntry; phasesMs: number; deltaMs: number }[] {
  const out: { entry: HarEntry; phasesMs: number; deltaMs: number }[] = [];
  for (const entry of entries) {
    const phasesMs = TIMING_PHASES.reduce(
      (acc, phase) => acc + (entry.timings[phase] as number),
      0,
    );
    const deltaMs = round1(entry.time - phasesMs);
    if (Math.abs(deltaMs) > toleranceMs) {
      out.push({ entry, phasesMs: round1(phasesMs), deltaMs });
    }
  }
  return out;
}

export type { HarTiming };
