import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { AppError } from "../shared/app-error.js";

const signatures: Array<{ mime: string; extension: string; matches: (buffer: Buffer) => boolean }> = [
  {
    mime: "image/jpeg",
    extension: "jpg",
    matches: (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  },
  {
    mime: "image/png",
    extension: "png",
    matches: (buffer) =>
      buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  },
  {
    mime: "image/webp",
    extension: "webp",
    matches: (buffer) =>
      buffer.length > 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
  }
];

function uploadDirectory(): string {
  return path.resolve(process.cwd(), env.UPLOAD_DIRECTORY);
}

export function detectImageMime(buffer: Buffer): { mimeType: string; extension: string } {
  const match = signatures.find((signature) => signature.matches(buffer));
  if (!match) {
    throw new AppError(415, "UNSUPPORTED_IMAGE", "La imagen debe ser JPEG, PNG o WebP");
  }
  return { mimeType: match.mime, extension: match.extension };
}

export async function saveTemporaryImage(buffer: Buffer): Promise<{ path: string; mimeType: string }> {
  if (buffer.length > env.MAX_IMAGE_BYTES) {
    throw new AppError(413, "IMAGE_TOO_LARGE", "La imagen supera el tamaño máximo permitido");
  }
  const { mimeType, extension } = detectImageMime(buffer);
  const directory = uploadDirectory();
  await fs.mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${crypto.randomUUID()}.${extension}`);
  await fs.writeFile(filePath, buffer, { flag: "wx", mode: 0o600 });
  return { path: filePath, mimeType };
}

export async function removeTemporaryImage(filePath: string | null | undefined): Promise<void> {
  if (!filePath) return;
  const directory = path.resolve(uploadDirectory());
  const resolved = path.resolve(filePath);
  if (path.dirname(resolved) !== directory) return;
  try {
    await fs.rm(resolved, { force: true });
  } catch (error) {
    process.stderr.write(
      JSON.stringify({
        level: "warn",
        operation: "temporary-image-cleanup",
        error: error instanceof Error ? error.message : "No se pudo eliminar el archivo temporal"
      }) + "\n"
    );
  }
}

export async function cleanupExpiredImages(): Promise<number> {
  const directory = uploadDirectory();
  await fs.mkdir(directory, { recursive: true });
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const cutoff = Date.now() - env.IMAGE_RETENTION_MINUTES * 60_000;
  let removed = 0;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const filePath = path.join(directory, entry.name);
    const stat = await fs.stat(filePath);
    if (stat.mtimeMs < cutoff) {
      await fs.rm(filePath, { force: true });
      removed += 1;
    }
  }
  return removed;
}
