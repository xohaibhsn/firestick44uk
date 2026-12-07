import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs";
import path from "path";
import { requireAdminPermission } from "../../lib/adminAuth";
import {
  contentTypeForExt,
  MediaStorageError,
  resolveMediaStorageRoot,
  resolveReceiptAbsolutePath,
} from "../../lib/mediaStorage";

/**
 * Private bank-receipt delivery — admin only (orders.view).
 * Rewritten from /media-private/receipts/:file → /api/admin-receipt?f=:file
 * Never serves public/ media trees.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return res.status(405).setHeader("Allow", "GET, HEAD").end();
  }

  const admin = await requireAdminPermission(req, res, "orders.view", { mutate: false });
  if (!admin) return;

  const raw = req.query.f;
  const file = Array.isArray(raw) ? raw[0] : String(raw || "");

  let abs: string | null = null;
  try {
    resolveMediaStorageRoot();
    abs = resolveReceiptAbsolutePath(file);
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
  const type = contentTypeForExt(ext, "receipt");
  const stat = fs.statSync(abs);
  const base = path.basename(abs);

  res.setHeader("Content-Type", type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Disposition", `inline; filename="${base}"`);
  res.setHeader("Content-Length", String(stat.size));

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
