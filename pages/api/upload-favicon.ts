import type { NextApiRequest, NextApiResponse } from "next";
import pool from "../../lib/db";
import { requireAdminPermission } from "../../lib/adminAuth";
import { recordMediaAsset } from "../../lib/mediaLibraryServer";
import { recordAdminAudit } from "../../lib/adminAudit";
import {
  FAVICON_IMAGE_FORMATS,
  FAVICON_MAX_RAW_BYTES,
  parseDataUrlImage,
  sanitizeUploadFilename,
} from "../../lib/imageUploadValidation";
import { invalidateFaviconCache } from "../../lib/hostingerResourceInvalidation";
import { invalidatePublicCmsCache } from "../../lib/publicCmsDataServer";
import { getClientIp } from "../../lib/rateLimit";
import {
  classifySiteContentEntityType,
  recordContentRevision,
} from "../../lib/contentRevisions";
import { MEDIA_FOLDER_PREFIX } from "../../lib/siteConfig";
import {
  isCloudinaryProviderActive,
  MediaStorageError,
  savePublicMediaFile,
} from "../../lib/mediaStorage";

export const config = { api: { bodyParser: { sizeLimit: "2mb" } } };

function clientIp(req: NextApiRequest): string | null {
  const ip = getClientIp(req).slice(0, 64);
  return ip === "unknown" ? null : ip;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const admin = await requireAdminPermission(req, res, "settings.manage");
  if (!admin) return;

  try {
    const { file, name } = req.body || {};
    if (!file || !name) return res.status(400).json({ error: "No file provided" });

    const parsed = parseDataUrlImage(file, {
      allowedFormats: FAVICON_IMAGE_FORMATS,
      maxRawBytes: FAVICON_MAX_RAW_BYTES,
      unsupportedMessage: "Unsupported favicon type. Use PNG, JPEG, or ICO.",
      invalidMagicMessage: "File content is not a valid PNG, JPEG, or ICO image",
    });
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const safeName = sanitizeUploadFilename(name, "favicon");
    const stamp = Date.now();

    let publicUrl = "";
    let publicId: string | null = null;
    let provider: "cloudinary" | "local" = "local";
    let format: string = parsed.data.format === "jpeg" ? "jpg" : parsed.data.format;
    let bytes: number = parsed.data.buffer.length;
    let width: number | null = null;
    let height: number | null = null;
    let resourceType: string = "image";

    if (isCloudinaryProviderActive()) {
      try {
        const cloudinary = (await import("../../lib/cloudinary")).default;
        // Unique public_id so Cloudinary URL changes on each upload (busts CDN/browser cache)
        const result = await cloudinary.uploader.upload(parsed.data.dataUrl, {
          folder: `${MEDIA_FOLDER_PREFIX}/favicon`,
          public_id: `favicon-${stamp}`,
          overwrite: true,
          invalidate: true,
          transformation: [
            { width: 180, height: 180, crop: "fit", quality: "auto", fetch_format: "png" },
          ],
        });
        publicUrl = `${result.secure_url}?v=${result.version || stamp}`;
        publicId = result.public_id || null;
        provider = "cloudinary";
        format = result.format || "png";
        bytes = result.bytes != null ? Number(result.bytes) : bytes;
        width = result.width != null ? Number(result.width) : null;
        height = result.height != null ? Number(result.height) : null;
        resourceType = result.resource_type || "image";
      } catch (err: unknown) {
        console.error("[upload-favicon] cloudinary upload failed", (err as Error)?.message || err);
        return res.status(500).json({ error: "Favicon upload failed" });
      }
    } else {
      try {
        const ext = format === "jpeg" ? "jpg" : format;
        const saved = savePublicMediaFile({
          bucket: "favicon",
          ext,
          buffer: parsed.data.buffer,
        });
        publicUrl = `${saved.publicUrl}?v=${stamp}`;
        bytes = saved.bytes;
        provider = "local";
      } catch (err: unknown) {
        if (err instanceof MediaStorageError) {
          return res.status(err.status).json({ error: err.publicMessage });
        }
        console.error("[upload-favicon] local write failed", (err as Error)?.message || err);
        return res.status(500).json({ error: "Favicon upload failed" });
      }
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [lockedRows]: any = await conn.query(
        `SELECT content_key, content_value, content_type, page_name, label
         FROM site_content WHERE content_key=? FOR UPDATE`,
        ["favicon_url"]
      );
      const locked = lockedRows?.[0];
      const prevVal = locked ? String(locked.content_value || "") : "";
      if (prevVal !== publicUrl) {
        const beforeValues: Record<string, string> = {};
        const beforeRows: Record<string, any> = {};
        if (locked) {
          beforeValues.favicon_url = prevVal;
          beforeRows.favicon_url = {
            content_type: locked.content_type,
            page_name: locked.page_name,
            label: locked.label,
          };
        }
        await recordContentRevision(
          {
            entityType: classifySiteContentEntityType(["favicon_url"]),
            entityId: "favicon_url",
            entityLabel: "favicon_url",
            revisionAction: "update",
            snapshot: {
              values: beforeValues,
              metadata: { rows: beforeRows, keys: ["favicon_url"] },
            },
            changedFields: ["favicon_url"],
            actor: admin,
          },
          conn
        );
      }
      await conn.query(
        `INSERT INTO site_content (content_key, content_value, content_type, page_name, label)
         VALUES ('favicon_url', ?, 'image', 'settings', 'Favicon URL')
         ON DUPLICATE KEY UPDATE
           content_value = VALUES(content_value),
           content_type = 'image',
           page_name = 'settings',
           label = 'Favicon URL'`,
        [publicUrl]
      );
      await conn.commit();
    } catch (err: unknown) {
      try {
        await conn.rollback();
      } catch {
        /* ignore */
      }
      console.error("[upload-favicon] site_content update failed", (err as Error)?.message || err);
      return res.status(500).json({ error: "Favicon upload failed" });
    } finally {
      conn.release();
    }

    invalidateFaviconCache();
    invalidatePublicCmsCache();

    const mediaId = await recordMediaAsset({
      url: publicUrl,
      publicId,
      provider,
      purpose: "favicon",
      originalName: safeName,
      mimeType: parsed.data.mime,
      format,
      bytes,
      width,
      height,
      resourceType,
      source: "upload",
      actor: admin,
    });

    await recordAdminAudit({
      actor: admin,
      action: "media.uploaded",
      entityType: "media",
      entityId: mediaId,
      summary: "Uploaded favicon",
      metadata: {
        purpose: "favicon",
        provider,
        format,
        bytes,
      },
      ip: clientIp(req),
    });

    return res.status(200).json({ success: true, url: publicUrl });
  } catch (error: unknown) {
    if (error instanceof MediaStorageError) {
      return res.status(error.status).json({ error: error.publicMessage });
    }
    console.error("[upload-favicon]", (error as Error)?.message || error);
    return res.status(500).json({ error: "Favicon upload failed" });
  }
}
