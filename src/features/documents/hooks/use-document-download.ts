'use client';

import { useState } from 'react';

import { retryViaJsonTransport, saveBlob } from '@/lib/utils/file-download';

import { documentDownloadName } from '../domain/google-native-download';

type Downloadable = { id: string; mime_type: string | null };

/**
 * Saves one document to the user's device through OUR download route. Shared
 * by the preview modal and the document tiles so both take the same path past
 * the office content filter: a plain fetch first, then the base64-in-JSON
 * envelope when the filter swaps the file for its block page.
 */
export function useDocumentDownload(): {
  downloading: boolean;
  failed: boolean;
  download: (doc: Downloadable, fileName: string) => Promise<void>;
} {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async (doc: Downloadable, fileName: string): Promise<void> => {
    if (downloading) return;
    setDownloading(true);
    setFailed(false);
    const endpoint = `/api/documents/${encodeURIComponent(doc.id)}/download`;
    try {
      const response = await fetch(endpoint, { cache: 'no-store' });
      if (response.ok) {
        saveBlob(await response.blob(), documentDownloadName(fileName, doc.mime_type));
        return;
      }
      // Our handler answers errors as JSON; anything else is the office content
      // filter's block page, which the base64 envelope gets past.
      const fromUs = response.headers.get('Content-Type')?.includes('application/json') === true;
      if (!fromUs && (await retryViaJsonTransport(endpoint))) return;
      throw new Error(`download ${response.status}`);
    } catch (err) {
      console.error('[documentDownload] failed', err);
      if (await retryViaJsonTransport(endpoint)) return;
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  return { downloading, failed, download };
}
