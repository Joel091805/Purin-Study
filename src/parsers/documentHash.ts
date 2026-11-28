import { db } from '../db/dexie'
import type { CachedDocument } from '../db/schema'

/**
 * Computes a lowercase hex SHA-256 digest of a file's raw bytes using Web Crypto.
 */
export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer)
  const hashBytes = new Uint8Array(hashBuffer)
  let hex = ''
  for (let i = 0; i < hashBytes.length; i += 1) {
    hex += hashBytes[i].toString(16).padStart(2, '0')
  }
  return hex
}

/**
 * Looks up a previously parsed document by its SHA-256 content hash in Dexie.
 */
export async function getCachedDocument(
  sha256: string,
): Promise<CachedDocument | undefined> {
  return db.cachedDocuments.get(sha256)
}

/**
 * Stores or updates a parsed document in Dexie so repeat imports skip parsing.
 */
export async function saveCachedDocument(doc: CachedDocument): Promise<void> {
  await db.cachedDocuments.put(doc)
}
