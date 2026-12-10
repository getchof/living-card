// Media storage for producer videos, artwork and AR targets.
//   - Vercel Blob when BLOB_READ_WRITE_TOKEN is set: the browser uploads straight
//     to Blob (no 4.5 MB function body limit); the server only issues upload tokens.
//   - Local disk (DATA_DIR/uploads) otherwise, via a raw-body POST.
import { handleUpload } from "@vercel/blob/client";
import { isAuthed } from "./auth.js";

export const blobEnabled = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const MB = 1024 * 1024;

export const UPLOAD_KINDS = {
  video: { types: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }, max: 80 * MB },
  // Optional sign-language version of the meet-the-maker video (accessibility).
  signVideo: { types: { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" }, max: 80 * MB },
  // Artwork and AR files are proxied through the app on Vercel (responses are capped at 4.5 MB).
  artwork: { types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, max: (blobEnabled ? 4 : 10) * MB },
  arFront: { types: { "image/png": "png" }, max: (blobEnabled ? 4 : 10) * MB },
  arMind: { types: { "application/octet-stream": "mind" }, max: (blobEnabled ? 4 : 20) * MB },
  // Product photos are only displayed (<img>), never read by canvas, so they're served straight from Blob.
  productImage: { types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }, max: 5 * MB },
};
export const PRODUCER_KINDS = ["video", "signVideo", "artwork", "arFront", "arMind"];

/** Express handler for the Blob client-upload token exchange. */
export async function blobUploadRoute(req, res) {
  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        if (!isAuthed(req) && !req.access) throw new Error("Login required"); // staff, or a producer account (set by requireAccess)
        const { kind } = JSON.parse(clientPayload || "{}");
        const spec = UPLOAD_KINDS[kind];
        if (!spec) throw new Error("Unknown upload kind");
        return {
          allowedContentTypes: Object.keys(spec.types),
          maximumSizeInBytes: spec.max,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {}, // the dashboard records the URL itself (callbacks can't reach localhost)
    });
    res.json(json);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

/** Only accept media URLs that point at this project's Blob store. */
export function isBlobUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
