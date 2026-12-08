/**
 * PHX-021 — admin env health (GET only).
 * Returns evaluate(process.env) + runtime probes. Never returns secret values or MEDIA_STORAGE_DIR path.
 */
import type { NextApiRequest, NextApiResponse } from "next";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { requireAdminPermission } from "../../lib/adminAuth";
import { setAdminNoStore } from "../../lib/adminNoStore";
import { evaluate, loadEnvManifest } from "../../lib/envManifest";
import {
  MediaStorageError,
  resolveMediaStorageRoot,
} from "../../lib/mediaStorage";
import pool from "../../lib/db";

async function probeDb(): Promise<{ ok: boolean }> {
  try {
    await pool.query("SELECT 1");
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

function probeMediaStorage(): { rootOk: boolean; writable: boolean } {
  try {
    const root = resolveMediaStorageRoot();
    const publicDir = path.join(root, "public");
    fs.mkdirSync(publicDir, { recursive: true });
    const probeName = ".probe-" + crypto.randomBytes(8).toString("hex");
    const probePath = path.join(publicDir, probeName);
    fs.writeFileSync(probePath, "ok", "utf8");
    fs.unlinkSync(probePath);
    return { rootOk: true, writable: true };
  } catch (err) {
    if (err instanceof MediaStorageError) {
      return { rootOk: false, writable: false };
    }
    return { rootOk: false, writable: false };
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  setAdminNoStore(res);
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).setHeader("Allow", "GET").json({ error: "Method not allowed" });
  }

  const admin = await requireAdminPermission(req, res, "settings.manage", {
    mutate: false,
  });
  if (!admin) return;

  const manifest = loadEnvManifest();
  const envRows = evaluate(process.env, { manifest });

  const indexable =
    String(process.env.NEXT_PUBLIC_SITE_INDEXABLE || "").trim() === "true";

  const mediaStorage = probeMediaStorage();
  const db = await probeDb();

  return res.status(200).json({
    ok: true,
    env: envRows,
    runtime: {
      nodeVersion: process.version,
      nodeEnv: String(process.env.NODE_ENV || ""),
      mediaStorage,
      db,
      indexable,
    },
  });
}
