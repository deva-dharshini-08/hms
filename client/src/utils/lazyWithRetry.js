import { lazy } from 'react';

const CHUNK_RELOAD_KEY = 'hms_chunk_reload';

export function isChunkLoadError(error) {
  const msg = String(error?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('chunkloaderror')
  );
}

/**
 * Wraps React.lazy with a single retry and a one-time page reload fallback
 * when a stale deployment chunk hash is requested after a new Vercel build.
 */
export function lazyWithRetry(importFn) {
  return lazy(async () => {
    try {
      const mod = await importFn();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // ignore storage errors
      }
      return mod;
    } catch (firstErr) {
      if (!isChunkLoadError(firstErr)) {
        throw firstErr;
      }

      // Brief retry for transient network glitches
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        const mod = await importFn();
        try {
          sessionStorage.removeItem(CHUNK_RELOAD_KEY);
        } catch {
          // ignore
        }
        return mod;
      } catch (secondErr) {
        if (typeof window !== 'undefined' && isChunkLoadError(secondErr)) {
          let alreadyReloaded = false;
          try {
            alreadyReloaded = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1';
            if (!alreadyReloaded) {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
            }
          } catch {
            // ignore
          }
          if (!alreadyReloaded) {
            window.location.reload();
            return new Promise(() => {});
          }
        }
        throw secondErr;
      }
    }
  });
}
