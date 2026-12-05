# HarLens — HTTP Archive (HAR) Analyzer CLI

A zero-dependency CLI that turns a `.har` capture into answers: which requests
are slow, which domains cost the most, where the errors are, and whether the
capture itself is internally consistent. Paste it into a CI job or run it
against a browser export after a slow page load.

## Why this exists

Browser DevTools export HAR files, but reading one by hand means scrolling
through thousands of JSON entries. The questions you actually ask are always
the same — *what was slow, what failed, who served the most bytes* — and
HarLens answers them in one command, with no dependencies to install and no
network access.

## Install

Requires Node.js 22.6+.

```bash
npm install
npm run build
npm link          # makes `harlens` available, or run it directly:
node dist/src/cli.js summary capture.har
```

## Usage

```bash
harlens summary capture.har            # overview: totals, status/MIME breakdowns, top domains, slowest
harlens slowest capture.har --top 20   # slowest requests with per-phase timing breakdown
harlens domains capture.har            # per-domain requests, bytes, average time
harlens errors capture.har             # only the 4xx/5xx responses
harlens timings capture.har            # aggregate stats per timing phase (blocked, dns, wait, ...)
harlens check capture.har              # verify entry time == sum of timing phases
harlens export capture.har --format csv > entries.csv
```

Every report command accepts `--json` for machine-readable output, and every
command accepts filters that combine with AND:

| Flag | Meaning |
| ---- | ------- |
| `--domain <host>` | Hostname contains `<host>` (case-insensitive) |
| `--status <code>` | Exact status (`404`) or class (`4xx`, `5xx`) |
| `--method <verb>` | HTTP method (`GET`, `POST`, …) |
| `--min-time <ms>` | Only entries taking at least `<ms>` |
| `--url <substr>` | URL contains `<substr>` (case-insensitive) |

```bash
# Which third-party scripts were slow?
harlens slowest capture.har --domain cdn.example.com --min-time 500

# Everything that failed, as JSON, for a CI gate
harlens errors capture.har --json
```

Exit codes: `0` success, `1` usage error, `2` invalid HAR file — or a failed
`check` (entries whose phases don't add up).

## Design decisions

- **Tolerant parser, strict shape checks.** Real exporters are sloppy: `-1`
  timings (HAR's "not applicable"), missing `pages`, absent optional fields.
  HarLens normalises those to sane defaults, but rejects a missing `log`
  object or a non-array `entries` with a precise message instead of guessing.
- **Pure functions over a small typed model.** Parsing, filtering, analysis
  and rendering are separate modules with no shared mutable state, so each
  report is independently testable — the CLI is a thin shell over them.
- **Nearest-rank percentiles.** p50/p95 use the nearest-rank method, the same
  definition most monitoring tools use, so numbers match what you'd see in
  Grafana or Datadog.
- **`check` exists because captures lie.** Exporters round, proxies rewrite
  timings, and hand-edited HAR files drift. Verifying that each entry's `time`
  equals the sum of its timing phases (±1 ms) catches corrupted captures
  before you draw conclusions from them.

## Example

```bash
$ harlens summary examples/sample.har.json
Pages: 1
Requests: 6
Total time: 2395 ms
Total transferred: 69.6 KB
Status codes:
  200: 4
  404: 1
  500: 1
...
```

See `examples/sample.har.json` for a small capture you can try every command
against.

## Tests

```bash
npm test   # builds, then runs 56 node:test tests (unit + CLI end-to-end)
```

## Tech stack

- TypeScript (strict mode), Node.js 22
- Zero runtime dependencies — the only packages are `typescript` and
  `@types/node`, both dev-only
- `node:test` + `node:assert/strict` for tests

## License

MIT
