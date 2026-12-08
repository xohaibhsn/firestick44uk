import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs";
import path from "path";
import {
  contentTypeForExt,
  MediaStorageError,
  resolveMediaStorageRoot,
  resolvePublicMediaAbsolutePath,
} from "../../lib/mediaStorage";

/**
 * Public media delivery — serves ONLY files under <MEDIA_STORAGE_DIR>/public/.
 * Rewritten from /media/:path* → /api/media?p=:path*
 * Never reads private/.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).setHeader("Allow", "GET, HEAD").end();
  }

  const raw = req.query.p;
  const rel = Array.isArray(raw) ? raw.join("/") : String(raw || "");

  let abs: string | null = null;
  try {
    // Ensure root is valid (prod guard) before serving.
    resolveMediaStorageRoot();
    abs = resolvePublicMediaAbsolutePath(rel);
  } catch (err) {
    if (err instanceof MediaStorageError) {
      return res.status(err.status).json({ error: err.publicMessage });
    }
    return res.status(404).end();
  }

  if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    return res.status(404).end();
  }

  const ext = path.extname(abs).slice(1).toLowerCase();
  const type = contentTypeForExt(ext, "public");
  const stat = fs.statSync(abs);
  const etag = `"${stat.size.toString(16)}-${Number(stat.mtimeMs).toString(16)}"`;
  const lastMod = stat.mtime.toUTCString();

  res.setHeader("Content-Type", type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.setHeader("ETag", etag);
  res.setHeader("Last-Modified", lastMod);
  res.setHeader("Content-Length", String(stat.size));

  const inm = req.headers["if-none-match"];
  if (inm && String(inm) === etag) {
    return res.status(304).end();
  }
  const ims = req.headers["if-modified-since"];
  // Compare at second precision (IMS / Last-Modified are second-resolution).
  if (ims && Date.parse(String(ims)) >= Math.floor(stat.mtimeMs / 1000) * 1000) {
    return res.status(304).end();
  }

  if (req.method === "HEAD") {
    return res.status(200).end();
  }

  const stream = fs.createReadStream(abs);
  stream.on("error", () => {
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  stream.pipe(res);
}
