import { BlobServiceClient } from "@azure/storage-blob";
import crypto from "node:crypto";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "video/mp4",
  "audio/mpeg",
  "audio/wav",
]);

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export class StorageValidationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "StorageValidationError";
    this.statusCode = statusCode;
  }
}

export function sanitizeBlobName(originalName: string, moduleTitle: string): string {
  const safeTitle = (moduleTitle || "module")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 60) || "module";

  const baseName = originalName.split(/[\\/]/).pop() || "";
  const lastDot = baseName.lastIndexOf(".");
  const ext =
    lastDot > 0 && lastDot < baseName.length - 1
      ? baseName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10)
      : "";

  const uniquePrefix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  return ext ? `modules/${uniquePrefix}-${safeTitle}.${ext}` : `modules/${uniquePrefix}-${safeTitle}`;
}

export async function uploadModuleAssetToAzure(
  file: Express.Multer.File,
  moduleTitle: string
): Promise<{ url: string; blobName: string; storage: "azure-blob" }> {
  if (!file || !file.buffer) {
    throw new StorageValidationError("No file provided", 400);
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new StorageValidationError("File exceeds maximum allowed size of 25 MB", 413);
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new StorageValidationError(
      `Unsupported file type: ${file.mimetype}. Allowed: PDF, PNG, JPEG, WEBP, MP4, MP3, WAV`,
      400
    );
  }

  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connectionString) {
    throw new StorageValidationError(
      "Azure Blob Storage is not configured (missing AZURE_STORAGE_CONNECTION_STRING)",
      503
    );
  }

  const containerName = process.env.AZURE_STORAGE_CONTAINER || "simulation-assets";
  const blobServiceClient = BlobServiceClient.fromConnectionString(connectionString);
  const containerClient = blobServiceClient.getContainerClient(containerName);
  const blobName = sanitizeBlobName(file.originalname, moduleTitle);
  const blockBlobClient = containerClient.getBlockBlobClient(blobName);

  await blockBlobClient.uploadData(file.buffer, {
    blobHTTPHeaders: {
      blobContentType: file.mimetype,
      blobContentDisposition: "inline",
    },
  });

  return {
    url: blockBlobClient.url,
    blobName,
    storage: "azure-blob",
  };
}
