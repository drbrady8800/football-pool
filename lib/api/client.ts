import { getApiUrl } from "@/lib/utils";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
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

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const { details, error } = data as { details?: unknown; error?: unknown };
      if (typeof details === "string" && details) return details;
      if (typeof error === "string" && error) return error;
    }
  } catch {
    // Non-JSON error body: use the fallback.
  }
  return fallback;
}

export async function apiFetch<T>(path: `/${string}`, options: ApiFetchOptions): Promise<T> {
  const { method = "GET", query, json, body, errorMessage, fixedMessage } = options;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) params.append(key, String(value));
  }
  const queryString = params.toString();
  const url = `${getApiUrl()}${path}${queryString ? `?${queryString}` : ""}`;

  const init: RequestInit = { method };
  if (json !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(json);
  } else if (body) {
    init.body = body;
  }

  const response = await fetch(url, init);
  if (!response.ok) {
    const message = fixedMessage ? errorMessage : await readErrorMessage(response, errorMessage);
    throw new ApiError(message, response.status);
  }
  return (await response.json()) as T;
}
