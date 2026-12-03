import { signInHref } from "@/lib/access";

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: unknown; // the error body, for callers that need more than the message

  constructor(message: string, status: number, code?: string, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export type ApiFetchOptions = {
  method?: "GET" | "POST" | "PUT";
  query?: Record<string, string | number | null | undefined>;
  json?: unknown;
  body?: FormData;
  errorMessage: string;
  // Always report errorMessage, ignoring any message sent by the server.
  fixedMessage?: boolean;
};

// Reads an error body once: the server's message (details, then error) and code.
export async function readError(response: Response): Promise<{ message?: string; code?: string; data?: unknown }> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const { details, error, code } = data as { details?: unknown; error?: unknown; code?: unknown };
      const message = typeof details === "string" && details ? details : typeof error === "string" && error ? error : undefined;
      return { message, code: typeof code === "string" && code ? code : undefined, data };
    }
  } catch {
    // Non-JSON error body: the caller uses its fallback.
  }
  return {};
}

// The parts of the browser this module touches. Clerk's documented way to get a
// token outside React is the global Clerk object (`Clerk.session.getToken()`);
// it is read from window so this module never imports Clerk and runs in Node tests.
type ClerkGlobal = {
  loaded?: boolean;
  session?: { getToken(options?: { skipCache?: boolean }): Promise<string | null> } | null;
};
type BrowserWindow = { Clerk?: ClerkGlobal; location: { href: string; assign(url: string): void } };

const TOKEN_TIMEOUT_MS = 5000;

function browserWindow(): BrowserWindow | undefined {
  return (globalThis as { window?: BrowserWindow }).window;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Timed out getting a session token")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// A 401 means the session cookie was missing or stale (tokens live about a
// minute; a laptop wakes with an old one). Ask Clerk for a fresh token:
// a token → repeat once (safe: the 401 came before any handler ran);
// no session → sign in and come back; Clerk unavailable or failing → give up.
async function recoverSession(url: string, init: RequestInit): Promise<Response | "sign_in" | null> {
  const clerk = browserWindow()?.Clerk;
  if (!clerk?.loaded) return null;
  if (!clerk.session) return "sign_in";
  let token: string | null;
  try {
    token = await withTimeout(clerk.session.getToken({ skipCache: true }), TOKEN_TIMEOUT_MS);
  } catch {
    return null;
  }
  if (!token) return "sign_in";
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}

function goToSignIn() {
  const win = browserWindow();
  if (!win) return;
  const here = new URL(win.location.href);
  win.location.assign(signInHref(`${here.pathname}${here.search}${here.hash}`));
}

export async function apiFetch<T>(path: `/${string}`, options: ApiFetchOptions): Promise<T> {
  const { method = "GET", query, json, body, errorMessage, fixedMessage } = options;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.append(key, String(value));
  }
  const queryString = params.toString();
  const url = `/api${path}${queryString ? `?${queryString}` : ""}`;

  const init: RequestInit = { method };
  if (json !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(json);
  } else if (body) {
    init.body = body;
  }

  let response = await fetch(url, init);
  if (response.status === 401) {
    const recovered = await recoverSession(url, init);
    if (recovered === "sign_in") goToSignIn();
    else if (recovered) response = recovered;
  }
  if (!response.ok) {
    const { message, code, data } = await readError(response);
    throw new ApiError(fixedMessage || !message ? errorMessage : message, response.status, code, data);
  }
  return (await response.json()) as T;
}
