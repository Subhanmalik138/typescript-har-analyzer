#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { domainStats, errorEntries, slowestRequests, summarize, timingMismatches, timingStats } from "./analyze.js";
import { entriesToCsv, entriesToJson } from "./export.js";
import { UsageError, HarError } from "./errors.js";
import { filterEntries, type EntryFilter } from "./filter.js";
import {
  renderCheck,
  renderDomains,
  renderErrors,
  renderSlowest,
  renderSummary,
  renderTimings,
} from "./format.js";
import { parseHar } from "./parse.js";
import type { HarFile } from "./types.js";

const VERSION = "1.0.0";

const USAGE = `harlens — analyze HTTP Archive (HAR) files

Usage:
  harlens <command> <file.har> [options]

Commands:
  summary    Overview: pages, requests, bytes, status/MIME breakdowns, top domains, slowest requests
  slowest    Slowest requests with per-phase timing breakdown
  domains    Per-domain request/byte/time statistics
  errors     Requests that returned 4xx/5xx
  timings    Aggregate timing-phase statistics (blocked, dns, connect, ssl, send, wait, receive)
  check      Verify each entry's time equals the sum of its timing phases
  export     Flatten entries to JSON or CSV

Options:
  --top N            Slowest: show N entries (default 10; summary shows 5)
  --domain <host>    Only entries whose hostname contains <host>
  --status <code>    Only entries with this status code, or class like 4xx / 5xx
  --method <verb>    Only entries with this HTTP method (e.g. GET)
  --min-time <ms>    Only entries taking at least <ms> milliseconds
  --url <substr>     Only entries whose URL contains <substr>
  --format <fmt>     Export: json or csv (default json)
  --json             Print the report as JSON instead of a text table
  --help, -h         Show this help
  --version, -v      Show the version

Exit codes: 0 success · 1 usage error · 2 invalid HAR file
`;

interface Options {
  top: number;
  filter: EntryFilter;
  format: "json" | "csv";
  json: boolean;
}

function parseArgs(argv: string[]): { command: string; file: string; options: Options } {
  const args = argv.slice(2);
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    process.stdout.write(USAGE);
    process.exit(0);
  }
  if (args[0] === "--version" || args[0] === "-v") {
    process.stdout.write(`harlens ${VERSION}\n`);
    process.exit(0);
  }
  const command = args[0] ?? "";
  const known = ["summary", "slowest", "domains", "errors", "timings", "check", "export"];
  if (!known.includes(command)) {
    throw new UsageError(`unknown command "${command}"\n\n${USAGE}`);
  }
  const file = args[1];
  if (file === undefined || file.startsWith("--")) {
    throw new UsageError(`missing <file.har> argument\n\n${USAGE}`);
  }
  const options: Options = { top: 10, filter: {}, format: "json", json: false };
  const rest = args.slice(2);
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i] ?? "";
    const value = (): string => {
      const next = rest[i + 1];
      if (next === undefined || next.startsWith("--")) {
        throw new UsageError(`option ${arg} needs a value`);
      }
      i += 1;
      return next;
    };
    switch (arg) {
      case "--top": {
        const n = Number(value());
        if (!Number.isInteger(n) || n < 1) throw new UsageError("--top must be a positive integer");
        options.top = n;
        break;
      }
      case "--domain":
        options.filter.domain = value();
        break;
      case "--status":
        options.filter.status = value();
        break;
      case "--method":
        options.filter.method = value();
        break;
      case "--min-time": {
        const n = Number(value());
        if (!Number.isFinite(n) || n < 0) throw new UsageError("--min-time must be a non-negative number");
        options.filter.minTimeMs = n;
        break;
      }
      case "--url":
        options.filter.urlContains = value();
        break;
      case "--format": {
        const fmt = value().toLowerCase();
        if (fmt !== "json" && fmt !== "csv") throw new UsageError('--format must be "json" or "csv"');
        options.format = fmt;
        break;
      }
      case "--json":
        options.json = true;
        break;
      case "--help":
      case "-h":
        process.stdout.write(USAGE);
        process.exit(0);
        break;
      default:
        throw new UsageError(`unknown option "${arg}"\n\n${USAGE}`);
    }
  }
  return { command, file, options };
}

function loadHar(file: string): HarFile {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new HarError(`cannot read ${file}: ${reason}`);
  }
  return parseHar(text);
}

function main(argv: string[]): void {
  const { command, file, options } = parseArgs(argv);
  const har = loadHar(file);
  const entries = filterEntries(har.log.entries, options.filter);

  switch (command) {
    case "summary": {
      const summary = summarize({ ...har.log, entries }, 5);
      process.stdout.write(
        options.json ? JSON.stringify(summary, null, 2) + "\n" : renderSummary(summary) + "\n",
      );
      break;
    }
    case "slowest": {
      const slowest = slowestRequests(entries, options.top);
      process.stdout.write(
        options.json ? JSON.stringify(slowest, null, 2) + "\n" : renderSlowest(slowest) + "\n",
      );
      break;
    }
    case "domains": {
      const domains = domainStats(entries);
      process.stdout.write(
        options.json ? JSON.stringify(domains, null, 2) + "\n" : renderDomains(domains) + "\n",
      );
      break;
    }
    case "errors": {
      const errors = errorEntries(entries);
      process.stdout.write(
        options.json ? JSON.stringify(errors, null, 2) + "\n" : renderErrors(errors) + "\n",
      );
      break;
    }
    case "timings": {
      const stats = timingStats(entries);
      process.stdout.write(
        options.json ? JSON.stringify(stats, null, 2) + "\n" : renderTimings(stats) + "\n",
      );
      break;
    }
    case "check": {
      const mismatches = timingMismatches(entries);
      if (options.json) {
        process.stdout.write(
          JSON.stringify(
            { total: entries.length, mismatches: mismatches.length, entries: mismatches },
            null,
            2,
          ) + "\n",
        );
      } else {
        process.stdout.write(renderCheck(mismatches, entries.length) + "\n");
      }
      process.exitCode = mismatches.length > 0 ? 2 : 0;
      break;
    }
    case "export": {
      process.stdout.write(options.format === "csv" ? entriesToCsv(entries) : entriesToJson(entries));
      break;
    }
    default:
      throw new UsageError(`unknown command "${command}"`);
  }
}

try {
  main(process.argv);
} catch (err) {
  if (err instanceof HarError) {
    process.stderr.write(`harlens: ${err.message}\n`);
    process.exit(err.exitCode);
  }
  throw err;
}
