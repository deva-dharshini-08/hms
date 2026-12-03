/**
 * API Response Helpers
 *
 * The shared Axios client (`services/api.js`) unwraps `response.data` in its
 * response interceptor, so service calls resolve to `{ success, message, data, meta? }`.
 * These helpers safely extract the payload and success flag without double-unwrapping
 * (`res.data?.data`) while remaining tolerant of raw Axios responses.
 */

export function unwrapData(res, fallback = null) {
  if (res === null || res === undefined) return fallback;
  if (
    res.data &&
    typeof res.data === 'object' &&
    !Array.isArray(res.data) &&
    'success' in res.data &&
    'data' in res.data
  ) {
    return res.data.data ?? fallback;
  }
  if (typeof res === 'object' && 'data' in res) {
    return res.data ?? fallback;
  }
  return res ?? fallback;
}

export function isApiSuccess(res) {
  if (!res || typeof res !== 'object') return false;
  if ('success' in res) return Boolean(res.success);
  if (res.data && typeof res.data === 'object' && 'success' in res.data) {
    return Boolean(res.data.success);
  }
  return false;
}

/**
 * Normalizes a file download response (direct Blob from api.js, raw Axios { data: Blob },
 * or raw text/array buffer) into a non-empty Blob with the expected MIME type.
 */
export function toDownloadBlob(res, mimeType = 'application/octet-stream') {
  const payload =
    typeof Blob !== 'undefined' && res instanceof Blob
      ? res
      : typeof Blob !== 'undefined' && res?.data instanceof Blob
        ? res.data
        : res && typeof res === 'object' && 'data' in res && res.data !== undefined
          ? res.data
          : res;

  if (payload === null || payload === undefined) {
    throw new Error('Empty download response received from server.');
  }
  if (typeof Blob !== 'undefined' && payload instanceof Blob) {
    if (payload.size === 0) {
      throw new Error('Downloaded file is empty.');
    }
    return payload.type ? payload : new Blob([payload], { type: mimeType });
  }
  const str = typeof payload === 'string' ? payload : String(payload);
  if (!str) {
    throw new Error('Downloaded file content is empty.');
  }
  return new Blob([payload], { type: mimeType });
}

export function triggerBlobDownload(res, filename, mimeType = 'application/octet-stream') {
  const blob = toDownloadBlob(res, mimeType);
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
  return blob;
}
