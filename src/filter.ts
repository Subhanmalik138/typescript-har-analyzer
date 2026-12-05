import type { HarEntry } from "./types.js";
import { hostnameOf, statusClass } from "./analyze.js";

export interface EntryFilter {
  /** Case-insensitive substring match against the request hostname. */
  domain?: string;
  /** Exact status code ("404") or class ("4xx", "5xx"). */
  status?: string;
  /** HTTP method, case-insensitive ("GET"). */
  method?: string;
  /** Keep only entries with time >= this many milliseconds. */
  minTimeMs?: number;
  /** Case-insensitive substring match against the full request URL. */
  urlContains?: string;
}

export function filterEntries(entries: HarEntry[], filter: EntryFilter): HarEntry[] {
  return entries.filter((entry) => {
    if (filter.domain !== undefined) {
      if (!hostnameOf(entry.request.url).includes(filter.domain.toLowerCase())) {
        return false;
      }
    }
    if (filter.status !== undefined) {
      const want = filter.status.toLowerCase();
      const status = entry.response.status;
      if (want.endsWith("xx")) {
        if (statusClass(status) !== want) return false;
      } else if (status !== Number(want)) {
        return false;
      }
    }
    if (filter.method !== undefined) {
      if (entry.request.method.toUpperCase() !== filter.method.toUpperCase()) {
        return false;
      }
    }
    if (filter.minTimeMs !== undefined && entry.time < filter.minTimeMs) {
      return false;
    }
    if (filter.urlContains !== undefined) {
      if (!entry.request.url.toLowerCase().includes(filter.urlContains.toLowerCase())) {
        return false;
      }
    }
    return true;
  });
}
