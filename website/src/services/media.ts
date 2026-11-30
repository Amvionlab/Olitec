import { getStoredToken } from "./auth";

export type MediaType = "article" | "video" | "social";

export interface MediaItem {
  id: string;
  type: MediaType;
  title: string;
  source: string;
  date: string;
  url: string;
  excerpt: string;
  badge: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MediaItemInput {
  type: MediaType;
  title: string;
  url: string;
  source?: string;
  date?: string;
  excerpt?: string;
  badge?: string;
}

const API_BASE_URL =
  typeof window !== "undefined"
    ? (process.env.NEXT_PUBLIC_API_BASE_URL || "/api").replace(/\/$/, "")
    : (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api").replace(/\/$/, "");

function authHeaderOnly(): Record<string, string> {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function authJsonHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...authHeaderOnly(),
  };
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    const message =
      payload?.error?.message ||
      payload?.message ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return payload.data as T;
}

export async function getMediaItems(type?: MediaType): Promise<MediaItem[]> {
  const qs = type ? `?type=${encodeURIComponent(type)}` : "";
  const res = await fetch(`${API_BASE_URL}/media${qs}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<MediaItem[]>(res);
}

export async function createMediaItem(input: MediaItemInput): Promise<MediaItem> {
  const res = await fetch(`${API_BASE_URL}/media`, {
    method: "POST",
    headers: authJsonHeaders(),
    credentials: "include",
    body: JSON.stringify(input),
  });
  return parseApiResponse<MediaItem>(res);
}

export async function updateMediaItem(
  id: string,
  input: Partial<MediaItemInput>,
): Promise<MediaItem> {
  const res = await fetch(`${API_BASE_URL}/media/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: authJsonHeaders(),
    credentials: "include",
    body: JSON.stringify(input),
  });
  return parseApiResponse<MediaItem>(res);
}

export async function deleteMediaItem(id: string): Promise<{ deleted: boolean; id: string }> {
  const res = await fetch(`${API_BASE_URL}/media/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaderOnly(),
    credentials: "include",
  });
  return parseApiResponse<{ deleted: boolean; id: string }>(res);
}
