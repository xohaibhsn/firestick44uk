/**
 * Server-only local media storage (PHX-019).
 * Never import from client components — uses fs / process.cwd / env.
 *
 * Layout under MEDIA_STORAGE_DIR (absolute; outside app dir in production):
 *   <root>/public/<bucket>/   — publicly served via /media/<bucket>/<file>
 *   <root>/private/receipts/  — admin-only via /media-private/receipts/<file>
 *
 * Purpose → bucket mapping (upload purposes from adminPermissions):
 *   logo → logo | whatsapp → whatsapp | favicon → favicon
 *   products → products | blog → blog | hero → hero | og → og
 *   (anything else public) → general
 *   receipts → private/receipts (not a public bucket)
 *
 * Provider: MEDIA_PROVIDER=local (default) | cloudinary.
 * Cloudinary is used ONLY when MEDIA_PROVIDER=cloudinary AND all CLOUDINARY_* are set.
 */

import crypto from "crypto";
import fs from "fs";
import path from "path";
export {
  isCloudinaryProviderActive,
  resolveMediaProvider,
  type MediaProviderChoice,
} from "./mediaProvider";

export const PUBLIC_MEDIA_BUCKETS = [
  "general",
  "logo",
  "whatsapp",
  "favicon",
  "products",
  "blog",
  "hero",
  "og",
] as const;

export type PublicMediaBucket = (typeof PUBLIC_MEDIA_BUCKETS)[number];

export const PUBLIC_EXTS = new Set(["jpg", "jpeg", "png", "webp", "gif", "ico"]);
export const RECEIPT_EXTS = new Set(["jpg", "jpeg", "png", "webp", "pdf"]);

const PUBLIC_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
};

const RECEIPT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export class MediaStorageError extends Error {
  status: number;
  /** Stable client-facing text (avoid returning Error.message directly — MULTI-92). */
  publicMessage: string;
  constructor(message: string, status = 503) {
    super(message);
    this.name = "MediaStorageError";
    this.status = status;
    this.publicMessage = message;
  }
}

export function purposeToPublicBucket(purpose: string): PublicMediaBucket {
  const p = String(purpose || "").toLowerCase();
  if ((PUBLIC_MEDIA_BUCKETS as readonly string[]).includes(p) && p !== "general") {
    return p as PublicMediaBucket;
  }
  return "general";
}

export function isPublicMediaBucket(value: unknown): value is PublicMediaBucket {
  return (PUBLIC_MEDIA_BUCKETS as readonly string[]).includes(String(value || ""));
}

export function contentTypeForExt(ext: string, kind: "public" | "receipt" = "public"): string {
  const e = String(ext || "")
    .toLowerCase()
    .replace(/^\./, "");
  if (kind === "receipt") return RECEIPT_MIME[e] || "application/octet-stream";
  return PUBLIC_MIME[e] || "application/octet-stream";
}

function normalizeExt(ext: string): string {
  return String(ext || "")
    .toLowerCase()
    .replace(/^\./, "")
    .replace(/[^a-z0-9]/g, "");
}

function randomFileId(): string {
  return crypto.randomBytes(16).toString("hex");
}

function isPathInside(parent: string, candidate: string): boolean {
  const rel = path.relative(parent, candidate);
  if (!rel || rel === "") return true;
  if (rel.startsWith("..")) return false;
  if (path.isAbsolute(rel)) return false;
  return true;
}

/** Case-insensitive "is inside cwd" check (Windows-safe). */
export function isPathInsideCwd(absPath: string, cwd = process.cwd()): boolean {
  const resolved = path.resolve(absPath);
  const root = path.resolve(cwd);
  const rel = path.relative(root, resolved);
  if (!rel || rel === "") return true;
  const norm = rel.replace(/\\/g, "/").toLowerCase();
  if (norm.startsWith("..")) return false;
  if (path.isAbsolute(rel)) return false;
  return true;
}

/**
 * Resolve storage root.
 * Production: MEDIA_STORAGE_DIR required, must exist/be creatable, must NOT be inside cwd.
 * Dev/test: defaults to <repo>/.local-media when unset.
 */
export function resolveMediaStorageRoot(options?: {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  nodeEnv?: string;
}): string {
  const env = options?.env || process.env;
  const cwd = options?.cwd || process.cwd();
  const nodeEnv = options?.nodeEnv ?? env.NODE_ENV ?? process.env.NODE_ENV ?? "development";
  const raw = String(env.MEDIA_STORAGE_DIR || "").trim();
  const isProd = nodeEnv === "production";

  if (isProd) {
    if (!raw) {
      throw new MediaStorageError(
        "MEDIA_STORAGE_DIR is required in production and must be an absolute path outside the app directory.",
        503
      );
    }
    if (!path.isAbsolute(raw)) {
      throw new MediaStorageError(
        "MEDIA_STORAGE_DIR must be an absolute path outside the app directory.",
        503
      );
    }
    const resolved = path.resolve(raw);
    if (isPathInsideCwd(resolved, cwd)) {
      throw new MediaStorageError(
        "MEDIA_STORAGE_DIR must not be inside the application directory (uploads would be wiped on deploy).",
        503
      );
    }
    return resolved;
  }

  if (raw) {
    if (!path.isAbsolute(raw)) {
      throw new MediaStorageError("MEDIA_STORAGE_DIR must be an absolute path.", 503);
    }
    return path.resolve(raw);
  }
  return path.resolve(cwd, ".local-media");
}

export function ensureMediaStorageRoot(root?: string): string {
  const resolved = root || resolveMediaStorageRoot();
  fs.mkdirSync(path.join(resolved, "public"), { recursive: true });
  fs.mkdirSync(path.join(resolved, "private", "receipts"), { recursive: true });
  for (const bucket of PUBLIC_MEDIA_BUCKETS) {
    fs.mkdirSync(path.join(resolved, "public", bucket), { recursive: true });
  }
  return resolved;
}

function publicDir(root: string, bucket: PublicMediaBucket): string {
  return path.join(root, "public", bucket);
}

function receiptsDir(root: string): string {
  return path.join(root, "private", "receipts");
}

/**
 * Reject traversal / absolute / encoded / backslash / NUL path segments.
 * Returns decoded relative path segments or null.
 */
export function sanitizePublicMediaRelPath(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw);
  if (!s || s.length > 500) return null;
  if (s.includes("\0")) return null;
  if (s.includes("\\")) return null;
  if (path.isAbsolute(s)) return null;
  // Decode once; reject if still encoded traversal or if decode changes meaning dangerously.
  let decoded = s;
  try {
    decoded = decodeURIComponent(s);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  if (decoded.includes("..")) return null;
  if (path.isAbsolute(decoded)) return null;
  // Normalize slashes and strip leading/
  const cleaned = decoded.replace(/^\/+/, "").replace(/\/+/g, "/");
  if (!cleaned || cleaned.includes("..")) return null;
  const parts = cleaned.split("/");
  if (parts.length !== 2) return null;
  const [bucket, file] = parts;
  if (!isPublicMediaBucket(bucket)) return null;
  if (!/^[A-Za-z0-9_-]{8,200}\.(jpg|jpeg|png|webp|gif|ico)$/i.test(file)) return null;
  if (file.toLowerCase().endsWith(".svg")) return null;
  return `${bucket}/${file}`;
}

export function sanitizeReceiptFileName(raw: unknown): string | null {
  if (raw == null) return null;
  const s = String(raw);
  if (!s || s.length > 300) return null;
  if (s.includes("\0") || s.includes("\\") || s.includes("/") || s.includes("..")) return null;
  if (path.isAbsolute(s)) return null;
  let decoded = s;
  try {
    decoded = decodeURIComponent(s);
  } catch {
    return null;
  }
  if (decoded !== s && (decoded.includes("..") || decoded.includes("/") || decoded.includes("\\"))) {
    return null;
  }
  const base = path.basename(decoded);
  if (base !== decoded) return null;
  if (!/^[A-Za-z0-9_-]{8,200}\.(jpg|jpeg|png|webp|pdf)$/i.test(base)) return null;
  return base;
}

function atomicWriteFile(destPath: string, data: Buffer): void {
  const dir = path.dirname(destPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
  const tmpPath = path.join(dir, tmpName);
  try {
    fs.writeFileSync(tmpPath, data);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

export type SavedPublicMedia = {
  absolutePath: string;
  publicUrl: string;
  bucket: PublicMediaBucket;
  fileName: string;
  ext: string;
  bytes: number;
};

export type SavedReceipt = {
  absolutePath: string;
  receiptPath: string;
  fileName: string;
  ext: string;
  bytes: number;
};

/** Write a public media object under <root>/public/<bucket>/. */
export function savePublicMediaFile(input: {
  bucket: PublicMediaBucket | string;
  ext: string;
  buffer: Buffer;
  root?: string;
}): SavedPublicMedia {
  const bucketRaw = String(input.bucket || "general");
  if (!isPublicMediaBucket(bucketRaw)) {
    throw new MediaStorageError(`Disallowed media bucket: ${bucketRaw}`, 400);
  }
  const ext = normalizeExt(input.ext);
  if (!PUBLIC_EXTS.has(ext) || ext === "svg") {
    throw new MediaStorageError(`Disallowed image extension: ${ext || "(none)"}`, 400);
  }
  const root = ensureMediaStorageRoot(input.root);
  const dir = publicDir(root, bucketRaw);
  const id = randomFileId();
  const fileName = `${id}.${ext}`;
  const dest = path.resolve(dir, fileName);
  if (!isPathInside(dir, dest)) {
    throw new MediaStorageError("Resolved media path escaped storage tree", 400);
  }
  atomicWriteFile(dest, input.buffer);
  return {
    absolutePath: dest,
    publicUrl: `/media/${bucketRaw}/${fileName}`,
    bucket: bucketRaw,
    fileName,
    ext,
    bytes: input.buffer.length,
  };
}

/** Write a private receipt under <root>/private/receipts/. */
export function saveReceiptFile(input: {
  ext: string;
  buffer: Buffer;
  root?: string;
  /** Optional fixed id (tests); otherwise random 32-hex. */
  id?: string;
}): SavedReceipt {
  const ext = normalizeExt(input.ext);
  if (!RECEIPT_EXTS.has(ext) || ext === "svg") {
    throw new MediaStorageError(`Disallowed receipt extension: ${ext || "(none)"}`, 400);
  }
  const root = ensureMediaStorageRoot(input.root);
  const dir = receiptsDir(root);
  const id = input.id || randomFileId();
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(id)) {
    throw new MediaStorageError("Invalid receipt id", 400);
  }
  const fileName = `${id}.${ext}`;
  const dest = path.resolve(dir, fileName);
  if (!isPathInside(dir, dest)) {
    throw new MediaStorageError("Resolved receipt path escaped storage tree", 400);
  }
  atomicWriteFile(dest, input.buffer);
  return {
    absolutePath: dest,
    receiptPath: `/media-private/receipts/${fileName}`,
    fileName,
    ext,
    bytes: input.buffer.length,
  };
}

/** Resolve a public /media relative path to an absolute file under <root>/public only. */
export function resolvePublicMediaAbsolutePath(
  relPath: unknown,
  root?: string
): string | null {
  const cleaned = sanitizePublicMediaRelPath(relPath);
  if (!cleaned) return null;
  let storageRoot: string;
  try {
    storageRoot = root || resolveMediaStorageRoot();
  } catch {
    return null;
  }
  const abs = path.resolve(storageRoot, "public", cleaned);
  const publicRoot = path.resolve(storageRoot, "public");
  if (!isPathInside(publicRoot, abs)) return null;
  // Never allow private tree via this resolver (relative to storage root only —
  // do not substring-match "private" on the absolute path; MEDIA_STORAGE_DIR
  // itself may legitimately contain a "private" path segment).
  const privateRoot = path.resolve(storageRoot, "private");
  if (isPathInside(privateRoot, abs)) {
    return null;
  }
  return abs;
}

/** Resolve a receipt basename under <root>/private/receipts only. */
export function resolveReceiptAbsolutePath(fileName: unknown, root?: string): string | null {
  const base = sanitizeReceiptFileName(fileName);
  if (!base) return null;
  let storageRoot: string;
  try {
    storageRoot = root || resolveMediaStorageRoot();
  } catch {
    return null;
  }
  const dir = receiptsDir(storageRoot);
  const abs = path.resolve(dir, base);
  if (!isPathInside(dir, abs)) return null;
  return abs;
}
