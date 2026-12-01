import "server-only";
import { randomUUID } from "node:crypto";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { RepairAttachment } from "@/db/schema";

const endpoint = process.env.S3_ENDPOINT || undefined;
const accessKeyId = process.env.S3_ACCESS_KEY_ID;
const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
const bucket = process.env.S3_BUCKET;
const region = process.env.S3_REGION ?? "auto";
const forcePathStyle = process.env.S3_FORCE_PATH_STYLE === "true";

if (!accessKeyId || !secretAccessKey || !bucket) {
  throw new Error(
    "Missing S3 storage configuration: ensure S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET are set",
  );
}

export const STORAGE_BUCKET = bucket;

const globalForS3 = globalThis as unknown as {
  s3Client: S3Client | undefined;
};

export const s3Client =
  globalForS3.s3Client ??
  new S3Client({
    ...(endpoint ? { endpoint } : {}),
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle,
  });

if (process.env.NODE_ENV !== "production") {
  globalForS3.s3Client = s3Client;
}

export type AttachmentStage = RepairAttachment["stage"];

const ALLOWED_KEY_PREFIXES = [
  "taxonomy/brands/",
  "taxonomy/models/",
  "repairs/",
] as const;

function sanitizeSlug(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!cleaned) {
    throw new Error("Invalid slug for object key");
  }
  return cleaned;
}

/**
 * Ensures every object key stored in PostgreSQL is a relative path under
 * an approved Baiki POS prefix (never a full URL, leading slash, or traversal).
 */
export function assertValidObjectKey(objectKey: string): string {
  if (
    !objectKey ||
    objectKey.startsWith("/") ||
    objectKey.includes("..") ||
    objectKey.startsWith("http://") ||
    objectKey.startsWith("https://")
  ) {
    throw new Error(
      `Invalid object key "${objectKey}": must be a relative path`,
    );
  }

  const hasValidPrefix = ALLOWED_KEY_PREFIXES.some((prefix) =>
    objectKey.startsWith(prefix),
  );

  if (!hasValidPrefix) {
    throw new Error(
      `Invalid object key "${objectKey}": must start with ${ALLOWED_KEY_PREFIXES.join(", ")}`,
    );
  }

  return objectKey;
}

export function buildBrandLogoKey(brandSlug: string): string {
  return `taxonomy/brands/${sanitizeSlug(brandSlug)}.webp`;
}

export function buildModelImageKey(modelSlug: string): string {
  return `taxonomy/models/${sanitizeSlug(modelSlug)}.webp`;
}

export function buildRepairAttachmentKey(
  ticketId: string,
  stage: AttachmentStage,
  fileId: string = randomUUID(),
): string {
  const safeTicketId = ticketId.trim();
  if (
    !safeTicketId ||
    safeTicketId.includes("/") ||
    safeTicketId.includes("..")
  ) {
    throw new Error("Invalid repair ticket ID for object key");
  }

  const stageSlug = stage.toLowerCase().replace(/_/g, "-");
  return `repairs/${safeTicketId}/${stageSlug}-${fileId}.webp`;
}

/**
 * Idempotently verifies the target bucket exists and creates it if absent
 * (useful for local RustFS setup; on AWS S3/R2 the bucket is typically pre-created).
 */
export async function ensureBucketExists(): Promise<void> {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: STORAGE_BUCKET }));
  } catch (error: unknown) {
    const statusCode =
      typeof error === "object" &&
      error !== null &&
      "$metadata" in error &&
      typeof (error as { $metadata?: { httpStatusCode?: number } }).$metadata
        ?.httpStatusCode === "number"
        ? (error as { $metadata: { httpStatusCode: number } }).$metadata
            .httpStatusCode
        : undefined;

    if (
      statusCode === 404 ||
      (error instanceof Error && error.name === "NotFound")
    ) {
      await s3Client.send(new CreateBucketCommand({ Bucket: STORAGE_BUCKET }));
      return;
    }

    throw error;
  }
}

/**
 * Uploads binary image data directly from a Server Action or Route Handler
 * and returns the relative `objectKey` to persist in PostgreSQL.
 */
export async function uploadObject(params: {
  objectKey: string;
  body: Buffer | Uint8Array;
  contentType?: string;
}): Promise<string> {
  const key = assertValidObjectKey(params.objectKey);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      Body: params.body,
      ContentType: params.contentType ?? "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  return key;
}

/**
 * Generates a short-lived presigned PUT URL so counter tablets/phones can upload
 * compressed WebP images directly to object storage without hitting Next.js body limits.
 */
export async function getPresignedUploadUrl(params: {
  objectKey: string;
  contentType?: string;
  expiresInSeconds?: number;
}): Promise<{ uploadUrl: string; objectKey: string }> {
  const key = assertValidObjectKey(params.objectKey);

  const uploadUrl = await getSignedUrl(
    s3Client,
    new PutObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
      ContentType: params.contentType ?? "image/webp",
    }),
    { expiresIn: params.expiresInSeconds ?? 300 },
  );

  return { uploadUrl, objectKey: key };
}

/**
 * Generates a temporary presigned GET URL for rendering a single taxonomy asset
 * or repair stage attachment.
 */
export async function getPresignedDownloadUrl(
  objectKey: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const key = assertValidObjectKey(objectKey);

  return getSignedUrl(
    s3Client,
    new GetObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
    }),
    { expiresIn: expiresInSeconds },
  );
}

/**
 * Batch-resolves multiple relative object keys into presigned GET URLs
 * (for brand/model grids and repair photo galleries).
 */
export async function getPresignedDownloadUrls(
  objectKeys: readonly (string | null | undefined)[],
  expiresInSeconds = 3600,
): Promise<Record<string, string>> {
  const uniqueKeys = Array.from(
    new Set(objectKeys.filter((k): k is string => Boolean(k))),
  );

  const entries = await Promise.all(
    uniqueKeys.map(async (key) => {
      const url = await getPresignedDownloadUrl(key, expiresInSeconds);
      return [key, url] as const;
    }),
  );

  return Object.fromEntries(entries);
}

/**
 * Deletes an object from storage (used when replacing logos/photos or removing attachments).
 */
export async function deleteObject(objectKey: string): Promise<void> {
  const key = assertValidObjectKey(objectKey);

  await s3Client.send(
    new DeleteObjectCommand({
      Bucket: STORAGE_BUCKET,
      Key: key,
    }),
  );
}
