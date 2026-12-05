import type { DomainStats, PhaseStats, Summary } from "./analyze.js";
import type { HarEntry } from "./types.js";

/** Human-readable byte size, e.g. 1536 -> "1.5 KB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit] ?? "KB"}`;
}

export function formatMs(ms: number): string {
  return `${ms} ms`;
}

function padRight(text: string, width: number): string {
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

/** Minimal column table: rows are string arrays, columns sized to content. */
export function renderTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)),
  );
  const line = (cells: string[]): string =>
    cells.map((c, i) => padRight(c, widths[i] ?? 0)).join("  ").replace(/\s+$/, "");
  const out = [line(headers), widths.map((w) => "-".repeat(w)).join("  ")];
  for (const row of rows) out.push(line(row));
  return out.join("\n");
}

function breakdownLines(title: string, record: Record<string, number>): string[] {
  const entries = Object.entries(record).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return [`${title}: (none)`];
  return [`${title}:`, ...entries.map(([key, count]) => `  ${key}: ${count}`)];
}

export function renderSummary(summary: Summary): string {
  const lines: string[] = [
    `Pages: ${summary.pages}`,
    `Requests: ${summary.entries}`,
    `Total time: ${formatMs(summary.totalTimeMs)}`,
    `Total transferred: ${formatBytes(summary.totalBytes)}`,
  ];
  if (summary.firstRequest) {
    lines.push(`First request: ${summary.firstRequest}`);
    lines.push(`Last request: ${summary.lastRequest}`);
  }
  lines.push(...breakdownLines("Status codes", summary.statusBreakdown));
  lines.push(...breakdownLines("Content types", summary.mimeBreakdown));
  lines.push("Top domains:");
  if (summary.topDomains.length === 0) {
    lines.push("  (none)");
  } else {
    lines.push(
      renderTable(
        ["Domain", "Reqs", "Bytes", "Avg time"],
        summary.topDomains.map((d) => [
          d.domain,
          String(d.requests),
          formatBytes(d.bytes),
          formatMs(d.avgTimeMs),
        ]),
      ),
    );
  }
  lines.push("Slowest requests:");
  if (summary.slowest.length === 0) {
    lines.push("  (none)");
  } else {
    lines.push(
      renderTable(
        ["Time", "Status", "Method", "URL"],
        summary.slowest.map((e) => [
          formatMs(e.time),
          String(e.response.status),
          e.request.method,
          e.request.url,
        ]),
      ),
    );
  }
  return lines.join("\n");
}

export function renderSlowest(entries: HarEntry[]): string {
  if (entries.length === 0) return "No requests matched.";
  return renderTable(
    ["Time", "Blocked", "DNS", "Connect", "Wait", "Receive", "Status", "Method", "URL"],
    entries.map((e) => [
      formatMs(e.time),
      formatMs(e.timings.blocked),
      formatMs(e.timings.dns),
      formatMs(e.timings.connect),
      formatMs(e.timings.wait),
      formatMs(e.timings.receive),
      String(e.response.status),
      e.request.method,
      e.request.url,
    ]),
  );
}

export function renderDomains(domains: DomainStats[]): string {
  if (domains.length === 0) return "No requests matched.";
  return renderTable(
    ["Domain", "Reqs", "Bytes", "Total time", "Avg time"],
    domains.map((d) => [
      d.domain,
      String(d.requests),
      formatBytes(d.bytes),
      formatMs(d.totalTimeMs),
      formatMs(d.avgTimeMs),
    ]),
  );
}

export function renderErrors(entries: HarEntry[]): string {
  if (entries.length === 0) return "No error responses (4xx/5xx).";
  return renderTable(
    ["Status", "Time", "Method", "URL"],
    entries.map((e) => [
      `${e.response.status} ${e.response.statusText}`.trim(),
      formatMs(e.time),
      e.request.method,
      e.request.url,
    ]),
  );
}

export function renderTimings(phases: PhaseStats[]): string {
  return renderTable(
    ["Phase", "Total", "Avg", "p50", "p95", "Max"],
    phases.map((p) => [
      p.phase,
      formatMs(p.totalMs),
      formatMs(p.avgMs),
      formatMs(p.p50Ms),
      formatMs(p.p95Ms),
      formatMs(p.maxMs),
    ]),
  );
}

export function renderCheck(
  mismatches: { entry: HarEntry; phasesMs: number; deltaMs: number }[],
  total: number,
): string {
  if (mismatches.length === 0) {
    return `OK: all ${total} entries reconcile (entry time == sum of timing phases, ±1 ms).`;
  }
  const lines = [
    `${mismatches.length} of ${total} entries do not reconcile (entry time != sum of phases):`,
    renderTable(
      ["Entry time", "Phases sum", "Delta", "Method", "URL"],
      mismatches.map((m) => [
        formatMs(m.entry.time),
        formatMs(m.phasesMs),
        `${m.deltaMs >= 0 ? "+" : ""}${m.deltaMs} ms`,
        m.entry.request.method,
        m.entry.request.url,
      ]),
    ),
  ];
  return lines.join("\n");
}
