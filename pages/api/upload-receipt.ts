import type { NextApiRequest, NextApiResponse } from "next";
import crypto from "crypto";
import { getClientIp, rateLimit } from "../../lib/rateLimit";
import { parseReceiptDataUrl } from "../../lib/receiptUploadContract";
import { MEDIA_FOLDER_PREFIX } from "../../lib/siteConfig";
import {
  isCloudinaryProviderActive,
  MediaStorageError,
  saveReceiptFile,
} from "../../lib/mediaStorage";

// Next.js requires a string literal here (imported constants are rejected).
export const config = {
  api: { bodyParser: { sizeLimit: "8mb" } },
};

const RECEIPT_FOLDER = `${MEDIA_FOLDER_PREFIX}/receipts`;

/** Public checkout receipt upload — fixed folder only, no admin session. */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { allowed } = rateLimit(`receipt-upload:${getClientIp(req)}`, 30, 15 * 60 * 1000);
  if (!allowed) return res.status(429).json({ error: "Too many upload attempts. Please try again later." });

  try {
    const { file } = req.body || {};
    if (!file) return res.status(400).json({ error: "No file provided" });

    const parsed = parseReceiptDataUrl(file);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const { mime, buffer } = parsed;
    const randomId = crypto.randomBytes(16).toString("hex");
    const dataUri = `data:${mime};base64,${buffer.toString("base64")}`;

    if (isCloudinaryProviderActive()) {
      const cloudinary = (await import("../../lib/cloudinary")).default;
      const isPdf = mime === "application/pdf";
      const result = await cloudinary.uploader.upload(dataUri, {
        folder: RECEIPT_FOLDER,
        resource_type: "auto",
        public_id: randomId,
        ...(isPdf
          ? {}
          : {
              transformation: [{ quality: 90 }],
            }),
      });
      return res.status(200).json({ path: result.secure_url });
    }

    const ext =
      mime === "application/pdf"
        ? "pdf"
        : mime === "image/png"
          ? "png"
          : mime === "image/webp"
            ? "webp"
            : "jpg";
    const saved = saveReceiptFile({
      ext,
      buffer,
      id: randomId,
    });
    return res.status(200).json({ path: saved.receiptPath });
  } catch (error: unknown) {
    if (error instanceof MediaStorageError) {
      return res.status(error.status).json({ error: error.publicMessage });
    }
    // Do not log file contents, paths with PII, or raw credentials.
    const e = error as { name?: string; http_code?: number; code?: string };
    console.error("[upload-receipt]", e?.name || "Error", e?.http_code || e?.code || "");
    return res.status(500).json({ error: "Upload failed" });
  }
}
