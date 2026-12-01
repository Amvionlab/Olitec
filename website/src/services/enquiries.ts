import type { SubmitResult } from "@/lib/types";
import type { EnquiryKind } from "@/content/forms";
import { apiPost, fileToUpload } from "@/lib/api";

export type EnquiryValues = Record<string, string>;

/** All inquiry kinds are live and stored in MySQL database */
export const savedEnquiryKinds: readonly EnquiryKind[] = [
  "service",
  "career",
  "partner",
  "consultation",
];

export async function submitEnquiry(
  kind: EnquiryKind,
  values: EnquiryValues,
  files: Record<string, File> = {},
): Promise<SubmitResult<{ reference?: string }>> {
  const name = (values.name || values.fullName || "Customer").trim();
  const email = (values.email || "").trim().toLowerCase();
  const mobile = (values.mobile || "").replace(/\D/g, "");
  const city = values.city || values.location || values.pincode || undefined;

  // The attachment (careers résumé or service photo) travels base64-encoded; the backend checks and stores it.
  const attachment = files.resume ?? files.photos;
  const file = attachment ? await fileToUpload(attachment) : undefined;

  const result = await apiPost<{ referenceNo: string }>("/inquiries", {
    kind,
    name,
    email,
    mobile,
    city,
    details: values,
    file,
  });

  if (!result.ok) {
    return {
      ok: false,
      message: result.message || "Failed to submit request.",
      fieldErrors: result.fields,
    };
  }

  return {
    ok: true,
    data: { reference: result.data.referenceNo },
    message: "Your submission has been received successfully.",
  };
}
