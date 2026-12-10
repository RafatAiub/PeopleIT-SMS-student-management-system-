import path from 'path';
import { env } from '../../../config/env';
import { storageEnvWarnings } from '../../../config/envChecks';
import { logger } from '../../../utils/logger';
import { LocalProvider } from './local.provider';
import { S3CompatibleProvider } from './s3.provider';
import type { StorageProvider } from './storage.types';

// =============================================================================
// T16: the ONE place that picks a storage provider. Everything else calls
// getStorage(). Tests may swap the provider with setStorageForTests().
// =============================================================================

let current: StorageProvider | null = null;

export function createStorageFromEnv(): StorageProvider {
  for (const w of storageEnvWarnings(env)) logger.warn(w);
  if (env.STORAGE_PROVIDER === 's3') {
    return new S3CompatibleProvider({
      bucket: (env.S3_BUCKET || env.AWS_S3_BUCKET)!,
      region: env.S3_REGION || env.AWS_REGION || 'auto',
      endpoint: env.S3_ENDPOINT || undefined,
      accessKeyId: (env.S3_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID)!,
      secretAccessKey: (env.S3_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY)!,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      publicBaseUrl: env.S3_PUBLIC_BASE_URL || undefined,
    });
  }
  return new LocalProvider(path.resolve(process.cwd(), env.STORAGE_LOCAL_PATH));
}

export function getStorage(): StorageProvider {
  if (!current) current = createStorageFromEnv();
  return current;
}

/** Tests only: use a specific provider (null = rebuild from env on next use). */
export function setStorageForTests(provider: StorageProvider | null): void {
  current = provider;
}

export type { StorageProvider } from './storage.types';
export { StorageNotFoundError, StorageTooLargeError } from './storage.types';
