import { apiGet, apiPost, type UploadPayload } from "@/lib/api";

/** Public warranty registration (Olitec web support sheet): address data, serial lookup and submit. */

export interface PincodeInfo {
  pincode: string;
  state: string;
  cities: string[];
}

export interface SerialProduct {
  serialNumber: string;
  productType: string;
  phase: string | null;
  model: string;
  productName: string;
  warrantyMonths: number;
}

export interface AddressValue {
  state: string;
  pincode: string;
  city: string;
  address: string;
}

export interface WarrantyRegistrationPayload {
  customerName: string;
  mobile: string;
  email: string;
  customerAddress: AddressValue;
  items: { serialNumber: string; serialPhoto: UploadPayload }[];
  installationDate: string;
  installerName: string;
  installerContact: string;
  installerAddress: AddressValue;
  installationPhoto: UploadPayload;
}

export interface WarrantyRegistrationResult {
  requestNumber: string;
  status: "pending";
  items: { serialNumber: string; model: string; productType: string }[];
}

const cache = new Map<string, Promise<unknown>>();
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const p = load().catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
  }
  return cache.get(key) as Promise<T>;
}

async function getData<T>(path: string): Promise<T> {
  const result = await apiGet<T>(path);
  if (!result.ok) throw new Error(result.message);
  return result.data;
}

export const getStates = () => cached("states", () => getData<string[]>("/locations/states"));
export const getStatePincodes = (state: string) =>
  cached(`pins:${state}`, () => getData<string[]>(`/locations/pincodes?state=${encodeURIComponent(state)}`));
export const getPincode = (pincode: string) => cached(`pin:${pincode}`, () => getData<PincodeInfo>(`/locations/pincodes/${pincode}`));

export function lookupSerial(serialNumber: string) {
  return apiPost<SerialProduct>("/warranty-registrations/serial-lookup", { serialNumber });
}

export function submitWarrantyRegistration(payload: WarrantyRegistrationPayload) {
  return apiPost<WarrantyRegistrationResult>("/warranty-registrations", payload);
}

/**
 * Phone photos are often 4–12 MB. Before upload they are redrawn at most 2000 px on the long side
 * as JPEG (about 0.3–1 MB), which keeps labels readable and the upload quick on mobile data.
 */
export async function preparePhoto(file: File): Promise<UploadPayload> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo (JPG, PNG or WebP).");
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("This photo could not be read. Please choose a JPG or PNG photo.");
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("This photo could not be read. Please choose another photo.");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const name = file.name.replace(/\.[^.]+$/, "") || "photo";
  return { fileName: `${name}.jpg`, contentType: "image/jpeg", dataBase64: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}
