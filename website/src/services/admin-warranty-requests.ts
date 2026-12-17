import { getAuthHeaders } from "./auth";

/** Admin: warranty registrations awaiting confirmation, and the warranty-card videos. */

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:4000/api").replace(/\/$/, "");

export type RequestStatus = "pending" | "approved" | "rejected";

export interface AdminAddress {
  state: string;
  pincode: string;
  city: string;
  address: string;
}

export interface WarrantyRequestSummary {
  id: number;
  requestNumber: string;
  customerName: string;
  mobile: string;
  email: string;
  city: string;
  state: string;
  installationDate: string | null;
  installerName: string;
  status: RequestStatus;
  units: number;
  serials: string[];
  createdAt: string;
}

export interface WarrantyRequestDetail extends WarrantyRequestSummary {
  customerAddress: AdminAddress;
  installerContact: string;
  installerAddress: AdminAddress;
  adminRemark: string | null;
  reviewedAt: string | null;
  installationPhotoId: number | null;
  items: {
    id: number;
    serialNumber: string;
    productType: string | null;
    model: string;
    productName: string | null;
    warrantyNumber: string | null;
    validUntil: string | null;
    photoId: number | null;
  }[];
}

export interface QrVideo {
  code: string;
  label: string;
  path: string;
  url: string | null;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(getAuthHeaders() as HeadersInit);
  if (init.body) headers.set("content-type", "application/json");
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers, cache: "no-store" });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) throw new Error(body?.error?.message || `Request failed (${res.status})`);
  return body.data as T;
}

export const listWarrantyRequests = (status?: string, q?: string) => {
  const qs = new URLSearchParams();
  if (status) qs.set("status", status);
  if (q?.trim()) qs.set("q", q.trim());
  return call<{ items: WarrantyRequestSummary[]; counts: Partial<Record<RequestStatus, number>> }>(`/admin/warranty-requests?${qs}`);
};

export const getWarrantyRequest = (id: number) => call<WarrantyRequestDetail>(`/admin/warranty-requests/${id}`);

export const approveWarrantyRequest = (id: number, remark?: string) =>
  call<WarrantyRequestDetail>(`/admin/warranty-requests/${id}/approve`, { method: "POST", body: JSON.stringify(remark?.trim() ? { remark: remark.trim() } : {}) });

export const rejectWarrantyRequest = (id: number, remark: string) =>
  call<WarrantyRequestDetail>(`/admin/warranty-requests/${id}/reject`, { method: "POST", body: JSON.stringify({ remark: remark.trim() }) });

/** Photos need the admin token, so they are fetched and shown through an object URL. */
export async function fetchRequestPhoto(requestId: number, fileId: number): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/admin/warranty-requests/${requestId}/files/${fileId}`, {
    headers: getAuthHeaders() as HeadersInit,
  });
  if (!res.ok) throw new Error("Photo could not be loaded");
  return URL.createObjectURL(await res.blob());
}

export const getQrVideos = () => call<QrVideo[]>("/admin/qr-videos");
export const updateQrVideo = (code: string, url: string) =>
  call<QrVideo[]>(`/admin/qr-videos/${code}`, { method: "PUT", body: JSON.stringify({ url }) });
