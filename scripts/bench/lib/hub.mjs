/**
 * Minimal Hub REST client used by prepare/run.
 *
 * Only Node built-ins (global fetch). The client deliberately exposes the
 * official routes the stack already serves:
 *   POST /auth/email/login
 *   GET  /imodels/:id
 *   GET  /imodels/:id/changesets
 *   GET  /imodels/:id/changesets/:index/checkpoint
 *   GET  /imodels/:id/baselinefile
 *   POST /itwins, POST /imodels, DELETE /itwins/:id, DELETE /imodels/:id
 *
 * It never re-implements changeset validation or applies changesets.
 */

import { createHash } from 'node:crypto';
import { BenchError } from './errors.mjs';

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_LIST_PAGES = 100;

export class HubClient {
  constructor({ baseUrl, apiKey, token, fetchImpl = globalThis.fetch, timeoutMs = DEFAULT_TIMEOUT_MS }) {
    if (typeof baseUrl !== 'string' || baseUrl === '') throw new TypeError('baseUrl is required');
    if (typeof fetchImpl !== 'function') throw new TypeError('fetchImpl must be a function');
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.token = token;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  /** Authenticate with the local stack service/admin account. */
  async login(email, password) {
    if (!email || !password) {
      throw new BenchError('AUTH_CREDENTIALS_MISSING', 'Hub email/password are required');
    }
    const body = await this.request('POST', '/auth/email/login', {
      body: { email, password },
      auth: false,
    });
    if (typeof body?.token !== 'string' || body.token === '') {
      throw new BenchError('HUB_AUTH_INVALID', 'login response did not contain a token');
    }
    this.token = body.token;
    return this.token;
  }

  setToken(token) {
    this.token = token;
  }

  async request(method, pathOrUrl, { body, auth = true, headers = {}, expectedStatus, raw = false } = {}) {
    const url = pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')
      ? pathOrUrl
      : `${this.baseUrl}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
    const requestHeaders = {
      Accept: 'application/json',
      ...headers,
    };
    if (auth && this.token) requestHeaders.Authorization = `Bearer ${this.token}`;
    if (this.apiKey) requestHeaders['X-API-Key'] = this.apiKey;
    if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';

    let response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw new BenchError('HUB_UNREACHABLE', `Hub request failed: ${method} ${safeUrl(url)}`, {
        cause: error,
      });
    }

    if (expectedStatus !== undefined) {
      const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
      if (!allowed.includes(response.status)) {
        throw await this.httpError(response, method, url);
      }
    } else if (!response.ok) {
      throw await this.httpError(response, method, url);
    }

    if (raw) return response;
    if (response.status === 204) return undefined;
    const text = await response.text();
    if (text.trim() === '') return undefined;
    try {
      return JSON.parse(text);
    } catch {
      throw new BenchError('HUB_INVALID_JSON', `Hub returned non-JSON for ${method} ${safeUrl(url)}`);
    }
  }

  async httpError(response, method, url) {
    let detail;
    try {
      const text = await response.text();
      detail = text.slice(0, 2048);
    } catch {
      detail = undefined;
    }
    return new BenchError(
      'HUB_HTTP_ERROR',
      `Hub ${method} ${safeUrl(url)} returned HTTP ${response.status}`,
      { details: { status: response.status, body: detail } },
    );
  }

  async getImodel(iModelId) {
    const body = await this.request('GET', `/imodels/${encodeURIComponent(iModelId)}`);
    if (!body?.iModel) throw new BenchError('HUB_INVALID_RESPONSE', 'iModel response is missing iModel');
    return body.iModel;
  }

  async getChangesetsPage(iModelId, { top = 200, order = 'index asc', continuationToken } = {}) {
    const params = new URLSearchParams();
    params.set('$top', String(top));
    params.set('$orderBy', order);
    if (continuationToken) params.set('$continuationToken', continuationToken);
    return this.request(
      'GET',
      `/imodels/${encodeURIComponent(iModelId)}/changesets?${params.toString()}`,
    );
  }

  /** Fetch the complete chain, oldest first. */
  async getAllChangesets(iModelId, { pageSize = 200, maxChangesets = 10_000 } = {}) {
    const all = [];
    let page = await this.getChangesetsPage(iModelId, { top: pageSize, order: 'index asc' });
    let pages = 0;
    while (true) {
      pages += 1;
      if (pages > MAX_LIST_PAGES) {
        throw new BenchError('HUB_LIST_TOO_LARGE', `changeset listing exceeded ${MAX_LIST_PAGES} pages`);
      }
      const entries = page?.changesets;
      if (!Array.isArray(entries)) {
        throw new BenchError('HUB_INVALID_RESPONSE', 'changeset list is missing changesets[]');
      }
      all.push(...entries);
      if (all.length > maxChangesets) {
        throw new BenchError('HUB_LIST_TOO_LARGE', `changeset listing exceeded ${maxChangesets} entries`);
      }
      const next = page?._links?.next?.href;
      if (!next) break;
      page = await this.request('GET', next);
    }
    all.sort((a, b) => a.index - b.index);
    return all;
  }

  async getHead(iModelId) {
    const page = await this.getChangesetsPage(iModelId, { top: 1, order: 'index desc' });
    const head = page?.changesets?.[0];
    if (!head) {
      return { id: '', index: 0, fileSize: 0, parentId: '', state: 'empty' };
    }
    return head;
  }

  async getChangesetByIndex(iModelId, index) {
    const page = await this.request(
      'GET',
      `/imodels/${encodeURIComponent(iModelId)}/changesets?$top=1&afterIndex=${index - 1}&lastIndex=${index}`,
    );
    const entry = page?.changesets?.find((item) => item.index === index);
    if (!entry) {
      throw new BenchError('HUB_CHANGESET_NOT_FOUND', `changeset index ${index} not found in iModel ${iModelId}`);
    }
    return entry;
  }

  /**
   * Resolve the current-or-preceding successful checkpoint for an index.
   * Returns null on the official 404 (no successful checkpoint).
   */
  async getCheckpoint(iModelId, indexOrId) {
    try {
      const body = await this.request(
        'GET',
        `/imodels/${encodeURIComponent(iModelId)}/changesets/${encodeURIComponent(String(indexOrId))}/checkpoint`,
      );
      return body?.checkpoint ?? null;
    } catch (error) {
      if (error instanceof BenchError && error.details?.status === 404) return null;
      throw error;
    }
  }

  async getLatestCheckpoint(iModelId) {
    try {
      const body = await this.request('GET', `/imodels/${encodeURIComponent(iModelId)}/briefcases/checkpoint`);
      return body?.checkpoint ?? null;
    } catch (error) {
      if (error instanceof BenchError && error.details?.status === 404) return null;
      throw error;
    }
  }

  async getBaselineInfo(iModelId) {
    return this.request('GET', `/imodels/${encodeURIComponent(iModelId)}/baselinefile`);
  }

  async createItwin(displayName) {
    const body = await this.request('POST', '/itwins', {
      body: { displayName, subClass: 'Project' },
      expectedStatus: [200, 201],
    });
    if (!body?.iTwin?.id) throw new BenchError('HUB_INVALID_RESPONSE', 'iTwin create response is missing iTwin.id');
    return body.iTwin;
  }

  async createImodel({ iTwinId, name }) {
    const body = await this.request('POST', '/imodels', {
      body: { iTwinId, name },
      expectedStatus: [200, 201],
    });
    if (!body?.iModel?.id) throw new BenchError('HUB_INVALID_RESPONSE', 'iModel create response is missing iModel.id');
    return body.iModel;
  }

  async deleteImodel(iModelId) {
    return this.request('DELETE', `/imodels/${encodeURIComponent(iModelId)}`, { expectedStatus: [200, 204] });
  }

  async deleteItwin(iTwinId) {
    return this.request('DELETE', `/itwins/${encodeURIComponent(iTwinId)}`, { expectedStatus: [200, 204] });
  }

  /**
   * Poll until the baseline is initialized.
   * The local stack generates the baseline asynchronously (webhook-agent);
   * this function never creates or uploads a substitute baseline.
   */
  async waitForImodelInitialized(iModelId, { timeoutMs = 10 * 60_000, pollMs = 5_000, onProgress } = {}) {
    const deadline = Date.now() + timeoutMs;
    let lastState = 'unknown';
    while (Date.now() < deadline) {
      const imodel = await this.getImodel(iModelId);
      lastState = imodel.state ?? 'unknown';
      if (onProgress) onProgress({ state: lastState, at: new Date().toISOString() });
      if (lastState === 'initialized') return imodel;
      if (lastState === 'failed' || lastState === 'missingFiles') {
        throw new BenchError(
          'BASELINE_FAILED',
          `iModel ${iModelId} baseline reached terminal state "${lastState}"`,
          { details: { state: lastState } },
        );
      }
      await sleep(pollMs);
    }
    throw new BenchError(
      'BASELINE_TIMEOUT',
      `iModel ${iModelId} did not reach initialized within ${timeoutMs}ms (last state: ${lastState})`,
    );
  }

  /** HEAD a presigned URL to obtain content length (best effort). */
  async headContentLength(url) {
    if (!url) return null;
    try {
      const response = await this.fetchImpl(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) return null;
      const value = response.headers.get('content-length');
      return value === null ? null : Number(value);
    } catch {
      return null;
    }
  }

  /** Download one object and return {bytes, sha256}. Used only for explicit verification. */
  async downloadBytes(url) {
    const response = await this.fetchImpl(url, { signal: AbortSignal.timeout(this.timeoutMs) });
    if (!response.ok) {
      throw new BenchError('HUB_DOWNLOAD_FAILED', `download returned HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return {
      bytes: buffer.length,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    };
  }
}

export function safeUrl(value) {
  try {
    const url = new URL(String(value));
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return String(value).split('?')[0];
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
