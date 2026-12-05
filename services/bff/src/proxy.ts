/**
 * Zero-dependency hand-rolled reverse proxy (fetch-based).
 *
 * Ruling (RW1-T3): the BFF's proxied surface is small (one /api face plus nine
 * HUB prefix passthroughs), so instead of pulling http-proxy-middleware we
 * forward with the built-in fetch API and stream bodies both ways.
 *
 * Correctness notes:
 *   - Hop-by-hop headers are dropped; Host/Content-Length are re-derived by
 *     fetch; Accept-Encoding is stripped so upstream answers in identity and
 *     the response framing stays consistent with what we forward.
 *   - Response headers are re-streamed (chunked); upstream Content-Length /
 *     Content-Encoding / Transfer-Encoding are dropped because we cannot
 *     guarantee byte-identical framing after forwarding.
 *   - Request paths are forwarded verbatim (req.originalUrl) — no rewrite.
 *   - G1 #2: internal service credentials are never accepted from the browser
 *     and are not forwarded upstream. The BFF is a user-facing edge; the Hub's
 *     signed service channel + per-iModel OBO belongs to MS/WA/worker, not to
 *     a client request. A browser-supplied X-API-Key / X-Service-Token /
 *     X-OBO-Token / X-Service-Name is stripped on every face (both /api and
 *     the HUB passthrough prefixes). User Authorization/Cookie forwarding is
 *     unchanged.
 */

import { Readable } from 'node:stream';
import type { NextFunction, Request, Response } from 'express';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

/**
 * Internal service credentials. These are never a browser credential and must
 * not pass through the user-facing edge in either direction. Node lower-cases
 * incoming header names; the check is case-insensitive regardless.
 */
const SERVICE_CREDENTIAL_HEADERS = new Set([
  'x-api-key',
  'x-service-token',
  'x-obo-token',
  'x-service-name',
]);

/** Headers we never forward to the upstream. */
const REQUEST_STRIP = new Set([...HOP_BY_HOP, 'host', 'content-length', 'accept-encoding']);

/** Headers we never forward back to the client. */
const RESPONSE_STRIP = new Set([...HOP_BY_HOP, 'content-length', 'content-encoding']);

export function createProxyHandler(upstreamOrigin: string) {
  const upstream = new URL(upstreamOrigin).origin;

  return async function proxyHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const target = new URL(req.originalUrl || req.url, upstream);

      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.headers)) {
        const name = key.toLowerCase();
        if (REQUEST_STRIP.has(name)) continue;
        if (SERVICE_CREDENTIAL_HEADERS.has(name)) continue;
        if (value === undefined) continue;
        headers[name] = Array.isArray(value) ? value.join(', ') : value;
      }

      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const upstreamRes = await fetch(target, {
        method: req.method,
        headers,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        body: hasBody ? (Readable.toWeb(req) as any) : undefined,
        duplex: 'half',
        redirect: 'manual',
      });

      res.status(upstreamRes.status);
      upstreamRes.headers.forEach((value, key) => {
        if (RESPONSE_STRIP.has(key)) return;
        if (key.startsWith('access-control-')) return; // CORS is owned by the BFF single point
        res.setHeader(key, value);
      });

      if (upstreamRes.body) {
        Readable.fromWeb(upstreamRes.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
      } else {
        res.end();
      }
    } catch (err) {
      next(err);
    }
  };
}
