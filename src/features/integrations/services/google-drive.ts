import { timeoutSignal } from '@/lib/http/with-timeout';

import {
  DRIVE_SUBFOLDER_NAMES,
  caseFolderName,
  type DriveFileMeta,
  type DriveUploadResult,
} from '../domain/drive-folder-naming';
import type { IntegrationProvider, IntegrationRow } from '../types';

import { buildMultipartUploadBody } from './google-drive-multipart';
import { refreshAccessToken, RefreshTokenError } from './google-oauth';
import { markIntegrationDisconnected, persistRefreshedAccessToken } from './integrations.service';

// Re-export domain types/constants for backward compatibility with the prior
// `from './google-drive'` import shape used by sync, uploader, and backup
// services. New callers should import from '../domain/drive-folder-naming'.
export { DRIVE_SUBFOLDER_NAMES, caseFolderName };
export type { DriveFileMeta, DriveUploadResult };

export type DriveFilePlacement = {
  trashed: boolean;
  parents: string[];
  name: string | null;
  mimeType: string | null;
};

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const STREAM_DOWNLOAD_TIMEOUT_MS = 55_000;

/** Escape a value for use inside the Drive query DSL (`name = '...'`).
 *  Order matters: backslashes first, then quotes — otherwise the second
 *  pass would mangle the backslashes the first pass adds. */
function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export class GoogleDriveClient {
  private accessToken: string | null;
  private tokenExpiresAt: number;
  // Singleton in-flight refresh so concurrent callers don't double-refresh
  // and race to overwrite each other's persisted token.
  private refreshPromise: Promise<string> | null = null;

  constructor(private integration: IntegrationRow) {
    this.accessToken = integration.access_token;
    this.tokenExpiresAt = integration.token_expires_at
      ? new Date(integration.token_expires_at).getTime()
      : 0;
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.tokenExpiresAt > Date.now() + 60_000) {
      return this.accessToken;
    }
    if (!this.integration.refresh_token) {
      throw new Error('No refresh token on integration');
    }
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      try {
        const tokens = await refreshAccessToken(this.integration.refresh_token!);
        this.accessToken = tokens.access_token;
        this.tokenExpiresAt = Date.now() + tokens.expires_in * 1000;
        await persistRefreshedAccessToken(
          this.integration.provider as IntegrationProvider,
          this.accessToken,
          new Date(this.tokenExpiresAt).toISOString(),
        );
        return this.accessToken;
      } catch (err) {
        // Permanent failure (invalid_grant etc.): admin must reconnect.
        // Flip integration to status='error' so the UI shows it and we
        // stop attempting silent refreshes on every request.
        if (err instanceof RefreshTokenError && err.permanent) {
          await markIntegrationDisconnected(
            this.integration.provider as IntegrationProvider,
            err.message,
          ).catch((markErr) => console.error('failed to mark integration disconnected', markErr));
        }
        throw err;
      }
    })();

    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  private async authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await this.getAccessToken();
    // 8 s deadline per call. A Vercel function (60 s budget) needs to survive
    // a couple of retries — letting a hung Drive call hold a function until
    // the platform kills it cascade-burns concurrency.
    return fetch(url, {
      ...init,
      signal: init.signal ?? timeoutSignal(),
      headers: {
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
    });
  }

  /**
   * Retry transient Drive failures (429 rate limit, 5xx server errors) with
   * exponential backoff. Honors Retry-After header when present. Read-only
   * methods (GET) opt in; mutations bypass retry to stay idempotent.
   */
  private async authedFetchRetry(
    url: string,
    init: RequestInit = {},
    retries = 2,
  ): Promise<Response> {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const res = await this.authedFetch(url, init);
      const transient = res.status === 429 || res.status === 502 || res.status === 503;
      if (!transient || attempt === retries) return res;
      const retryAfter = res.headers.get('Retry-After');
      const delayMs = retryAfter
        ? Math.min(Number(retryAfter) * 1000, 10_000)
        : Math.min(500 * 2 ** attempt, 4_000);
      await new Promise((r) => setTimeout(r, delayMs));
    }
    // Unreachable - the loop returns or throws - but TS doesn't infer it.
    return this.authedFetch(url, init);
  }

  async findFolder(name: string, parentId?: string): Promise<string | null> {
    const parts = [
      `name = '${escapeDriveQueryValue(name)}'`,
      `mimeType = '${FOLDER_MIME}'`,
      `trashed = false`,
    ];
    if (parentId) parts.push(`'${parentId}' in parents`);
    const q = parts.join(' and ');
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1&spaces=drive`;
    const res = await this.authedFetchRetry(url);
    if (!res.ok) throw new Error(`Drive folder search failed: ${res.status}`);
    const data = (await res.json()) as { files: { id: string; name: string }[] };
    return data.files[0]?.id ?? null;
  }

  async createFolder(
    name: string,
    parentId?: string,
    appProperties?: Record<string, string>,
  ): Promise<string> {
    const body: Record<string, unknown> = { name, mimeType: FOLDER_MIME };
    if (parentId) body.parents = [parentId];
    if (appProperties) body.appProperties = appProperties;
    const res = await this.authedFetch(`${DRIVE_API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Drive folder create failed: ${res.status}`);
    const data = (await res.json()) as { id: string };
    return data.id;
  }

  async ensureFolder(name: string, parentId?: string): Promise<string> {
    const existing = await this.findFolder(name, parentId);
    if (existing) return existing;
    return this.createFolder(name, parentId);
  }

  /**
   * Find a folder by an appProperty key/value pair. More reliable than
   * name-based lookup: rename / reorganize on Drive doesn't break us, and
   * the lookup matches a stable id we control.
   */
  async findFolderByAppProperty(
    key: string,
    value: string,
    parentId?: string,
  ): Promise<string | null> {
    const parts = [
      `mimeType = '${FOLDER_MIME}'`,
      `trashed = false`,
      `appProperties has { key='${key}' and value='${escapeDriveQueryValue(value)}' }`,
    ];
    if (parentId) parts.push(`'${parentId}' in parents`);
    const q = parts.join(' and ');
    const url = `${DRIVE_API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1&spaces=drive`;
    const res = await this.authedFetchRetry(url);
    if (!res.ok) throw new Error(`Drive appProperty lookup failed: ${res.status}`);
    const data = (await res.json()) as { files: { id: string; name: string }[] };
    return data.files[0]?.id ?? null;
  }

  async uploadFile(file: {
    content: ArrayBuffer | Uint8Array;
    name: string;
    mimeType: string;
    parentId: string;
  }): Promise<DriveUploadResult> {
    const { body, contentType } = buildMultipartUploadBody(file);
    const res = await this.authedFetch(
      `${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`,
      {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body,
      },
    );

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Drive upload failed: ${res.status} ${text}`);
    }
    return (await res.json()) as DriveUploadResult;
  }

  /** Download a file's raw text content (used to read a backup JSON back). */
  /**
   * Drive's pre-generated thumbnail URL for a file, or null when Drive has
   * none (very fresh uploads, some formats). Drive renders these for PDFs,
   * images (HEIC included) and Office files alike, at tens of kilobytes —
   * which is what makes document-grid tiles affordable. The link is
   * short-lived and unauthenticated; callers should fetch it immediately.
   */
  async getThumbnailLink(fileId: string, sizePx = 640): Promise<string | null> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=thumbnailLink&supportsAllDrives=true`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { thumbnailLink?: string };
    if (!data.thumbnailLink) return null;
    // The default link ends with a size directive like "=s220" — swap it.
    return data.thumbnailLink.replace(/=s\d+$/, `=s${sizePx}`);
  }

  /** Current display name of a file/folder, or null if it's gone (404). */
  async getFileName(fileId: string): Promise<string | null> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=name,trashed`,
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Drive file get failed: ${res.status}`);
    const data = (await res.json()) as { name: string; trashed: boolean };
    return data.trashed ? null : data.name;
  }

  /**
   * Prove that a cached case_folder_id still points at the folder this app
   * created for the same case. A files.list query can legally return 200 + []
   * for a wrong/inaccessible parent, which must never be interpreted as
   * "every document was deleted" by the reconciliation sweep.
   */
  async isManagedCaseFolder(fileId: string, caseId: string): Promise<boolean> {
    const fields = 'id,mimeType,trashed,appProperties';
    const params = new URLSearchParams({ fields, supportsAllDrives: 'true' });
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    );
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`Drive case folder verification failed: ${res.status}`);
    const data = (await res.json()) as {
      mimeType?: string;
      trashed?: boolean;
      appProperties?: Record<string, string>;
    };
    return (
      data.trashed !== true &&
      data.mimeType === FOLDER_MIME &&
      data.appProperties?.caseFolderId === caseId
    );
  }

  /**
   * Confirm a file that was absent from the folder snapshot is truly gone.
   * A live file may simply have been moved into a nested/custom folder; only
   * 404 or Drive trash should be reconciled as a deletion on the site.
   */
  async isLiveFile(fileId: string): Promise<boolean> {
    const fields = 'id,trashed';
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=${encodeURIComponent(fields)}`,
    );
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`Drive file verification failed: ${res.status}`);
    const data = (await res.json()) as { trashed?: boolean };
    return data.trashed !== true;
  }

  /**
   * Read a file/folder's current parents for exact-mirror reconciliation.
   * `null` means Drive returned 404. Callers must treat every other failure as
   * unknown (fail closed), never as proof that a file left a managed tree.
   */
  async getFilePlacement(fileId: string): Promise<DriveFilePlacement | null> {
    const fields = 'id,name,mimeType,trashed,parents';
    const params = new URLSearchParams({ fields, supportsAllDrives: 'true' });
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Drive file placement verification failed: ${res.status}`);
    const data = (await res.json()) as {
      name?: unknown;
      mimeType?: unknown;
      trashed?: boolean;
      parents?: unknown;
    };
    return {
      trashed: data.trashed === true,
      parents: Array.isArray(data.parents)
        ? data.parents.filter((parent): parent is string => typeof parent === 'string')
        : [],
      name: typeof data.name === 'string' ? data.name : null,
      mimeType: typeof data.mimeType === 'string' ? data.mimeType : null,
    };
  }

  /**
   * Move a live Drive file to one exact parent folder. Google Drive v3 only
   * supports parent changes through addParents/removeParents, so first read
   * the authoritative parent and then PATCH the delta. Mutations are not
   * retried: an ambiguous timeout must be reconciled by a later Drive sync.
   */
  async moveFile(
    fileId: string,
    targetParentId: string,
  ): Promise<{ changed: boolean; previousParents: string[] }> {
    const placement = await this.getFilePlacement(fileId);
    if (!placement || placement.trashed) {
      throw new Error('Drive file move failed: file is missing or trashed');
    }

    const previousParents = [...placement.parents];
    const alreadyExact = previousParents.length === 1 && previousParents[0] === targetParentId;
    if (alreadyExact) return { changed: false, previousParents };

    const params = new URLSearchParams({
      fields: 'id,parents',
      supportsAllDrives: 'true',
    });
    if (!previousParents.includes(targetParentId)) {
      params.set('addParents', targetParentId);
    }
    const removeParents = previousParents.filter((parent) => parent !== targetParentId);
    if (removeParents.length > 0) {
      params.set('removeParents', removeParents.join(','));
    }

    const res = await this.authedFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      },
    );
    if (!res.ok) throw new Error(`Drive file move failed: ${res.status}`);
    return { changed: true, previousParents };
  }

  /**
   * Give one person read access to a file/folder (Google sends its own
   * "shared with you" email). Used to open a case's ID + collateral folders
   * to the appraiser the case is sent to. Re-sharing an existing reader is a
   * no-op on Drive's side.
   */
  async shareWithReader(fileId: string, email: string): Promise<void> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}/permissions?sendNotificationEmail=true&supportsAllDrives=true`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: email }),
      },
    );
    if (!res.ok) throw new Error(`Drive share failed: ${res.status}`);
  }

  /** Rename a file/folder in place — same id, same parents, same contents. */
  async renameFile(fileId: string, name: string): Promise<void> {
    const res = await this.authedFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?fields=id`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      },
    );
    if (!res.ok) throw new Error(`Drive rename failed: ${res.status}`);
  }

  /** Keep the upstream body streaming for browser downloads larger than a
   *  serverless function's buffered-response limit. */
  async downloadFileResponse(fileId: string): Promise<Response> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
      { signal: timeoutSignal(STREAM_DOWNLOAD_TIMEOUT_MS) },
    );
    if (!res.ok) throw new Error(`Drive download failed: ${res.status}`);
    return res;
  }

  /** Raw bytes of a Drive file — used for email attachments and printing. */
  async downloadFileBytes(fileId: string): Promise<Buffer> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    );
    if (!res.ok) throw new Error(`Drive download failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  /** Stream a Google-native file in an explicit export format. */
  async exportFileResponse(fileId: string, mimeType: string): Promise<Response> {
    const params = new URLSearchParams({ mimeType });
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}/export?${params.toString()}`,
      { signal: timeoutSignal(STREAM_DOWNLOAD_TIMEOUT_MS) },
    );
    if (!res.ok) throw new Error(`Drive export failed: ${res.status}`);
    return res;
  }

  /** PDF remains the portable format used by printing and email attachments. */
  async exportFileAsPdfResponse(fileId: string): Promise<Response> {
    return this.exportFileResponse(fileId, 'application/pdf');
  }

  async exportFileAsPdf(fileId: string): Promise<Buffer> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}/export?mimeType=application%2Fpdf`,
    );
    if (!res.ok) throw new Error(`Drive export failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async downloadFileText(fileId: string): Promise<string> {
    const res = await this.authedFetchRetry(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    );
    if (!res.ok) throw new Error(`Drive download failed: ${res.status}`);
    return res.text();
  }

  /**
   * Move a file to Drive's bin. Used when the advisor deletes a document in
   * the app: the office expects the two sides to match, but a delete driven
   * from a UI click should stay recoverable — Drive keeps a binned file for 30
   * days. Permanent removal is retention's job (deleteFile).
   */
  async trashFile(fileId: string): Promise<void> {
    const params = new URLSearchParams({ supportsAllDrives: 'true' });
    const res = await this.authedFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      },
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Drive trash failed: ${res.status}`);
    }
  }

  async deleteFile(fileId: string): Promise<void> {
    const params = new URLSearchParams({ supportsAllDrives: 'true' });
    const res = await this.authedFetch(
      `${DRIVE_API}/files/${encodeURIComponent(fileId)}?${params.toString()}`,
      { method: 'DELETE' },
    );
    if (!res.ok && res.status !== 404) {
      throw new Error(`Drive delete failed: ${res.status}`);
    }
  }

  async listFolderFiles(folderId: string): Promise<DriveFileMeta[]> {
    const q = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`;
    const fields = 'files(id,name,mimeType,size,webViewLink,modifiedTime,createdTime)';
    const params = new URLSearchParams({
      q,
      fields,
      pageSize: '200',
      spaces: 'drive',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    const url = `${DRIVE_API}/files?${params.toString()}`;
    const res = await this.authedFetchRetry(url);
    if (!res.ok) throw new Error(`Drive list folder failed: ${res.status}`);
    const data = (await res.json()) as { files: DriveFileMeta[] };
    return data.files ?? [];
  }

  /**
   * Paginated variant - follows nextPageToken until exhausted. Use this
   * (not listFolderFiles) whenever the absence of a file would be
   * interpreted as "deleted" - otherwise everything past file #200 would
   * appear gone and be wiped from our records.
   */
  async listFolderFilesPaginated(folderId: string): Promise<DriveFileMeta[]> {
    const q = `'${folderId}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`;
    const fields =
      'nextPageToken,files(id,name,mimeType,size,webViewLink,modifiedTime,createdTime)';
    const out: DriveFileMeta[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q,
        fields,
        pageSize: '1000',
        spaces: 'drive',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await this.authedFetchRetry(`${DRIVE_API}/files?${params.toString()}`);
      if (!res.ok) throw new Error(`Drive list folder failed: ${res.status}`);
      const data = (await res.json()) as {
        files: DriveFileMeta[];
        nextPageToken?: string;
      };
      if (data.files) out.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return out;
  }

  /**
   * Paginated like listFolderFilesPaginated. A case folder normally holds only
   * a dozen category subfolders, but a missing subfolder here means its files
   * are never scanned and would look "deleted" to the sweeper — so we must not
   * silently truncate at one page. Throws on any failed page so the caller's
   * safeListSubfolders flips listingsComplete=false instead of acting on a
   * partial view.
   */
  async listSubfolders(parentId: string): Promise<{ id: string; name: string }[]> {
    const q = `'${parentId}' in parents and trashed = false and mimeType = '${FOLDER_MIME}'`;
    const fields = 'nextPageToken,files(id,name)';
    const out: { id: string; name: string }[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({
        q,
        fields,
        pageSize: '1000',
        spaces: 'drive',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const res = await this.authedFetchRetry(`${DRIVE_API}/files?${params.toString()}`);
      if (!res.ok) throw new Error(`Drive list subfolders failed: ${res.status}`);
      const data = (await res.json()) as {
        files: { id: string; name: string }[];
        nextPageToken?: string;
      };
      if (data.files) out.push(...data.files);
      pageToken = data.nextPageToken;
    } while (pageToken);
    return out;
  }
}
