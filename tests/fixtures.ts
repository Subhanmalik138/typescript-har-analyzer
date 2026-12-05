import type { HarEntry, HarFile } from "../src/types.js";

export function makeEntry(partial: Partial<HarEntry> & { url: string }): HarEntry {
  return {
    startedDateTime: "2026-12-05T10:00:00.000Z",
    time: 100,
    request: {
      method: "GET",
      url: partial.url,
      httpVersion: "HTTP/1.1",
      headersSize: 200,
      bodySize: 0,
    },
    response: {
      status: 200,
      statusText: "OK",
      httpVersion: "HTTP/1.1",
      headersSize: 150,
      bodySize: 1000,
      content: { size: 1000, mimeType: "text/html" },
    },
    timings: { blocked: 5, dns: 10, connect: 15, send: 1, wait: 60, receive: 9, ssl: 0 },
    ...partial,
  };
}

/** A small but realistic capture: 6 entries across 3 hosts, one 404, one 500. */
export function sampleHar(): HarFile {
  return {
    log: {
      version: "1.2",
      creator: { name: "WebInspector", version: "1.0" },
      pages: [
        {
          startedDateTime: "2026-12-05T10:00:00.000Z",
          id: "page_1",
          title: "https://example.com/",
        },
      ],
      entries: [
        makeEntry({
          url: "https://example.com/",
          time: 320,
          response: {
            status: 200,
            statusText: "OK",
            httpVersion: "HTTP/1.1",
            headersSize: 300,
            bodySize: 5200,
            content: { size: 5200, mimeType: "text/html; charset=utf-8" },
          },
          timings: { blocked: 2, dns: 12, connect: 30, send: 1, wait: 232, receive: 25, ssl: 18 },
        }),
        makeEntry({
          url: "https://example.com/style.css",
          time: 80,
          response: {
            status: 200,
            statusText: "OK",
            httpVersion: "HTTP/1.1",
            headersSize: 180,
            bodySize: 2400,
            content: { size: 2400, mimeType: "text/css" },
          },
          timings: { blocked: 1, dns: 0, connect: 0, send: 1, wait: 70, receive: 8, ssl: 0 },
        }),
        makeEntry({
          url: "https://cdn.example.net/app.js",
          time: 540,
          response: {
            status: 200,
            statusText: "OK",
            httpVersion: "HTTP/2",
            headersSize: 220,
            bodySize: 48000,
            content: { size: 48000, mimeType: "application/javascript" },
          },
          timings: { blocked: 3, dns: 20, connect: 40, send: 2, wait: 405, receive: 45, ssl: 25 },
        }),
        makeEntry({
          url: "https://cdn.example.net/logo.png",
          time: 210,
          response: {
            status: 200,
            statusText: "OK",
            httpVersion: "HTTP/2",
            headersSize: 190,
            bodySize: 15200,
            content: { size: 15200, mimeType: "image/png" },
          },
          timings: { blocked: 1, dns: 0, connect: 0, send: 1, wait: 180, receive: 28, ssl: 0 },
        }),
        makeEntry({
          url: "https://example.com/missing.png",
          time: 45,
          response: {
            status: 404,
            statusText: "Not Found",
            httpVersion: "HTTP/1.1",
            headersSize: 160,
            bodySize: 180,
            content: { size: 180, mimeType: "text/html" },
          },
          timings: { blocked: 1, dns: 0, connect: 0, send: 1, wait: 40, receive: 3, ssl: 0 },
        }),
        makeEntry({
          url: "https://api.example.org/v1/users",
          time: 1200,
          request: {
            method: "POST",
            url: "https://api.example.org/v1/users",
            httpVersion: "HTTP/1.1",
            headersSize: 260,
            bodySize: 48,
          },
          response: {
            status: 500,
            statusText: "Internal Server Error",
            httpVersion: "HTTP/1.1",
            headersSize: 210,
            bodySize: 320,
            content: { size: 320, mimeType: "application/json" },
          },
          timings: { blocked: 2, dns: 15, connect: 35, send: 2, wait: 1080, receive: 46, ssl: 20 },
        }),
      ],
    },
  };
}
