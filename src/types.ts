// Shared types for the HAR 1.2 format (https://w3c.github.io/web-performance/specs/HAR/Overview.html).
// Only the fields HarLens reads are modelled; unknown fields are ignored.

export interface HarTiming {
  blocked: number;
  dns: number;
  connect: number;
  send: number;
  wait: number;
  receive: number;
  ssl: number;
}

export interface HarEntry {
  startedDateTime: string;
  time: number;
  request: {
    method: string;
    url: string;
    httpVersion: string;
    headersSize: number;
    bodySize: number;
  };
  response: {
    status: number;
    statusText: string;
    httpVersion: string;
    headersSize: number;
    bodySize: number;
    content: {
      size: number;
      mimeType: string;
    };
  };
  timings: HarTiming;
}

export interface HarPage {
  startedDateTime: string;
  id: string;
  title: string;
}

export interface HarLog {
  version: string;
  creator: { name: string; version: string };
  pages: HarPage[];
  entries: HarEntry[];
}

export interface HarFile {
  log: HarLog;
}

/** A timing phase name, as used by `--phase` filters and timing reports. */
export type TimingPhase = keyof HarTiming;

export const TIMING_PHASES: TimingPhase[] = [
  "blocked",
  "dns",
  "connect",
  "ssl",
  "send",
  "wait",
  "receive",
];
