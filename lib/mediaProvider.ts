/**
 * Media provider selection (PHX-019).
 * Safe to import from server modules that must stay free of fs (e.g. receiptPathPolicy).
 *
 * MEDIA_PROVIDER = "local" (default) | "cloudinary"
 * Cloudinary is used ONLY when MEDIA_PROVIDER=cloudinary AND all CLOUDINARY_* are set.
 */

export type MediaProviderChoice = "local" | "cloudinary";

export function cloudinaryEnvComplete(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
}

/** Active delivery/storage provider. Default is local. */
export function resolveMediaProvider(
  env: NodeJS.ProcessEnv = process.env
): MediaProviderChoice {
  const raw = String(env.MEDIA_PROVIDER || "local")
    .trim()
    .toLowerCase();
  if (raw === "cloudinary" && cloudinaryEnvComplete(env)) return "cloudinary";
  return "local";
}

/** True only when Cloudinary is the active provider (opt-in). */
export function isCloudinaryProviderActive(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return resolveMediaProvider(env) === "cloudinary";
}
