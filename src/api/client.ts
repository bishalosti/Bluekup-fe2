import { env } from "@/lib/env";
import * as cognito from "@/auth/cognito";
import { signOut, useSession } from "@/auth/session";

/**
 * Typed fetch wrapper (spec sections 4 and 8).
 *  - Bearer ID token on every call; silent refresh and a single retry on 401
 *  - Every error body normalised to { message } (handles /scan and documents' Error / ErrorMessage)
 *  - 403 with a subscription message switches the app to the Subscription expired screen
 *  - Any other 403 is logged as a permission-map bug
 */

export type ApiErrorKind =
  | "validation" // 400
  | "unauthorized" // 401
  | "forbidden" // 403 (role)
  | "subscription" // 403 (subscription expired)
  | "notFound" // 404
  | "unprocessable" // 422
  | "server" // 5xx
  | "network" // no response
  | "preview"; // dev preview mode, no backend

export class ApiError extends Error {
  status: number;
  kind: ApiErrorKind;
  /** Form field named in a 400 message: "Invalid request: '<field>' — <reason>". */
  field?: string;
  /** The parsed response body, for 422 detail (e.g. document verification fields). */
  body?: unknown;

  constructor(status: number, kind: ApiErrorKind, message: string, body?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.kind = kind;
    this.body = body;
    if (kind === "validation") {
      const m = /'([\w.]+)'/.exec(message);
      if (m) this.field = m[1];
    }
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

const SUBSCRIPTION_RE = /subscription/i;

function kindFor(status: number, message: string): ApiErrorKind {
  if (status === 400) return "validation";
  if (status === 401) return "unauthorized";
  if (status === 403) return SUBSCRIPTION_RE.test(message) ? "subscription" : "forbidden";
  if (status === 404) return "notFound";
  if (status === 422) return "unprocessable";
  return "server";
}

const DEFAULT_MESSAGES: Record<number, string> = {
  400: "Some details are not valid.",
  401: "Your session has expired. Sign in again.",
  403: "You do not have permission for this action.",
  404: "Not found or you do not have access.",
  422: "This request could not be completed.",
  500: "Something went wrong on our side. Try again.",
};

/** Normalises any error body to a message (spec 8, last row). */
export function messageFromBody(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const msg = b.message ?? b.ErrorMessage ?? b.Error ?? b.error ?? b.detail;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  if (typeof body === "string" && body.trim() && body.length < 300) return body;
  return DEFAULT_MESSAGES[status] ?? DEFAULT_MESSAGES[500];
}

type QueryValue = string | number | boolean | null | undefined | (string | number)[];

export interface RequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Binary body (images, PDFs). Sent with its own content type. */
  file?: Blob;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  responseType?: "json" | "text";
}

function buildUrl(path: string, query?: Record<string, QueryValue>) {
  const url = new URL(env.apiBaseUrl + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value == null || value === "") continue;
      // Repeatable params (status, position_id) are sent as repeated keys.
      if (Array.isArray(value)) value.forEach((v) => url.searchParams.append(key, String(v)));
      else url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

async function parseBody(res: Response, responseType: "json" | "text") {
  const text = await res.text();
  if (responseType === "text" && res.ok) return text;
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Monitoring hook. Swap for Sentry once configured (spec 11). */
function reportPermissionBug(method: string, path: string, message: string) {
  console.error(`[permission-map] ${method} ${path} returned 403: ${message}. The permission map allowed a call the API rejects.`);
}

let refreshing: Promise<string | null> | null = null;
/** One refresh at a time, shared by all requests that got a 401. */
function refreshOnce() {
  refreshing ??= cognito.refreshIdToken().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  if (env.previewMode) {
    // Dev-only mock backend; tree-shaken from production because previewMode is false there.
    const { mockRequest } = await import("@/dev/mockApi");
    return (await mockRequest(method, path, { query: opts.query, body: opts.body })) as T;
  }

  const send = async (token: string | null) => {
    const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
    if (token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (opts.file) {
      body = opts.file;
      headers["Content-Type"] = opts.file.type || "application/octet-stream";
    } else if (opts.body !== undefined) {
      body = JSON.stringify(opts.body);
      headers["Content-Type"] = "application/json";
    }
    return fetch(buildUrl(path, opts.query), { method, headers, body, signal: opts.signal });
  };

  let res: Response;
  try {
    res = await send(await cognito.getIdToken());
    if (res.status === 401) {
      const fresh = await refreshOnce();
      if (!fresh) {
        signOut(); // the router sends the user to sign-in with a return URL
        throw new ApiError(401, "unauthorized", DEFAULT_MESSAGES[401]);
      }
      res = await send(fresh);
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(0, "network", "Cannot reach the server. Check your connection and try again.");
  }

  const data = await parseBody(res, opts.responseType ?? "json");
  if (res.ok) return data as T;

  const message = messageFromBody(data, res.status);
  const error = new ApiError(res.status, kindFor(res.status, message), message, data);

  if (error.kind === "unauthorized") signOut();
  if (error.kind === "subscription") useSession.getState().setSubscriptionExpired(message);
  if (error.kind === "forbidden") reportPermissionBug(method, path, message);
  throw error;
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, "body" | "file">) => request<T>("GET", path, opts),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("POST", path, { ...opts, body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>("PATCH", path, { ...opts, body }),
  delete: <T>(path: string, opts?: Omit<RequestOptions, "body" | "file">) => request<T>("DELETE", path, opts),
  upload: <T>(path: string, file: Blob, opts?: Omit<RequestOptions, "file" | "body">) =>
    request<T>("POST", path, { ...opts, file }),
};

/** Retry policy (spec 8): GET retried 2x with backoff on network or server errors; never on 4xx. */
export function shouldRetry(failureCount: number, error: unknown) {
  if (failureCount >= 2) return false;
  if (error instanceof ApiError) return error.kind === "network" || error.kind === "server";
  return false;
}

/**
 * Binary upload with real progress (XHR), same auth and error handling as `request`.
 * Used for passport scans and documents.
 */
export async function uploadWithProgress<T>(
  path: string,
  file: Blob,
  opts: { query?: Record<string, QueryValue>; onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<T> {
  if (env.previewMode) {
    const { mockUpload } = await import("@/dev/mockApi");
    return (await mockUpload(path, file, opts.query, opts.onProgress)) as T;
  }
  const token = await cognito.getIdToken();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildUrl(path, opts.query));
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.setRequestHeader("Accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.min(99, (e.loaded / e.total) * 100));
    };
    xhr.onerror = () => reject(new ApiError(0, "network", "Cannot reach the server. Check your connection and try again."));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.onload = () => {
      let data: unknown = xhr.responseText;
      try {
        data = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
      } catch {
        /* keep text */
      }
      opts.onProgress?.(100);
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data as T);
      const message = messageFromBody(data, xhr.status);
      const error = new ApiError(xhr.status, kindFor(xhr.status, message), message, data);
      if (error.kind === "unauthorized") signOut();
      if (error.kind === "subscription") useSession.getState().setSubscriptionExpired(message);
      if (error.kind === "forbidden") reportPermissionBug("POST", path, message);
      reject(error);
    };
    opts.signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
}

/** POST a file to a presigned S3 form (from GET /file-transfer-links?ops=upload). */
export function uploadToPresigned(
  target: { url: string; fields?: Record<string, string> },
  file: File,
  onProgress?: (pct: number) => void,
): Promise<void> {
  if (env.previewMode) {
    onProgress?.(100);
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const form = new FormData();
    Object.entries(target.fields ?? {}).forEach(([k, v]) => form.append(k, v));
    form.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", target.url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.min(99, (e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new ApiError(0, "network", "Upload failed. Check your connection and try again."));
    xhr.onload = () => {
      onProgress?.(100);
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new ApiError(xhr.status, "server", "The file storage rejected the upload. Try again."));
    };
    xhr.send(form);
  });
}
