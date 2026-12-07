import "server-only";

import ImageKit, { toFile } from "@imagekit/nodejs";

import { getServerEnv } from "@/env";
import { warnOnce } from "@/lib/warn-once";

/**
 * File storage on ImageKit (IMPLEMENTATION_PLAN.md § 2, § 10).
 * Personal files (resumes, recordings) are uploaded as private files and read
 * back only through short-lived signed URLs. The private key never leaves the
 * server.
 */

let client: ImageKit | undefined;

/** Thrown when storage is used without IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT. */
export class StorageUnavailableError extends Error {
  constructor() {
    super("File storage is not available: IMAGEKIT_PRIVATE_KEY or IMAGEKIT_URL_ENDPOINT is not set.");
    this.name = "StorageUnavailableError";
  }
}

export function isStorageConfigured() {
  const env = getServerEnv();
  return Boolean(env.IMAGEKIT_PRIVATE_KEY && env.IMAGEKIT_URL_ENDPOINT);
}

function getStorage() {
  const env = getServerEnv();
  if (!env.IMAGEKIT_PRIVATE_KEY || !env.IMAGEKIT_URL_ENDPOINT) {
    warnOnce(
      "storage",
      "[storage] IMAGEKIT_PRIVATE_KEY or IMAGEKIT_URL_ENDPOINT is not set, so file uploads are turned off. Set both in .env to use them.",
    );
    throw new StorageUnavailableError();
  }
  client ??= new ImageKit({ privateKey: env.IMAGEKIT_PRIVATE_KEY });
  return { client, urlEndpoint: env.IMAGEKIT_URL_ENDPOINT };
}

/** Top-level folders. Each user's files live under `<folder>/<userId>/`. */
export type StorageFolder = "resumes" | "recordings" | "exports";

/** Upload bytes as a private file. Returns the ids to store in the database. */
export async function uploadPrivateFile({
  bytes,
  fileName,
  folder,
  userId,
  useUniqueFileName = true,
}: {
  bytes: Uint8Array;
  fileName: string;
  folder: StorageFolder;
  userId: string;
  useUniqueFileName?: boolean;
}) {
  const { client } = getStorage();
  const uploaded = await client.files.upload({
    file: await toFile(bytes, fileName),
    fileName,
    folder: `/${folder}/${userId}`,
    isPrivateFile: true,
    useUniqueFileName,
  });
  if (!uploaded.fileId || !uploaded.filePath) {
    throw new Error("ImageKit accepted the upload but returned no file id or path.");
  }
  return { fileId: uploaded.fileId, filePath: uploaded.filePath };
}

/** A signed URL for a private file. Keep the expiry short: it works for anyone holding the link. */
export function signedFileUrl(filePath: string, expiresInSeconds = 300) {
  const { client, urlEndpoint } = getStorage();
  return client.helper.buildSrc({ urlEndpoint, src: filePath, signed: true, expiresIn: expiresInSeconds });
}

export async function signedFileUrlById(fileId: string, expiresInSeconds?: number) {
  const { client } = getStorage();
  const file = await client.files.get(fileId);
  if (!file.filePath) throw new Error("ImageKit returned no file path.");
  return signedFileUrl(file.filePath, expiresInSeconds);
}

/** Download a private file's bytes on the server (for example, to extract resume text). */
export async function downloadPrivateFile(filePath: string) {
  const response = await fetch(signedFileUrl(filePath, 60), { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not download ${filePath} from storage (HTTP ${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Delete a file. Used on account deletion and when an upload is abandoned. */
export async function deleteFile(fileId: string) {
  const { client } = getStorage();
  await client.files.delete(fileId);
}
