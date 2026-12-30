import type { NextFunction, Request, Response } from "express";
import { gzip } from "zlib";

/** Below this size the packing costs more than it saves. */
const MIN_BYTES = 1024;

/**
 * Sends larger JSON answers packed; they shrink to about a fifth. Only whole answers go
 * through `res.send`, so live streams and image files are left alone.
 */
export function compressResponses(req: Request, res: Response, next: NextFunction) {
  const send = res.send.bind(res);
  res.send = ((body?: unknown) => {
    // For an object Express calls `send` again with its JSON text.
    if (typeof body !== "string" || body.length < MIN_BYTES || res.getHeader("Content-Encoding")) {
      return send(body);
    }
    res.vary("Accept-Encoding");
    if (!req.acceptsEncodings("gzip")) return send(body);
    if (!res.getHeader("Content-Type")) res.type("html");
    // In the background, so other students' requests go on meanwhile.
    gzip(body, { level: 5 }, (error, packed) => {
      if (res.headersSent || res.destroyed) return;
      if (error) {
        send(body);
        return;
      }
      res.setHeader("Content-Encoding", "gzip");
      send(packed);
    });
    return res;
  }) as Response["send"];
  next();
}
