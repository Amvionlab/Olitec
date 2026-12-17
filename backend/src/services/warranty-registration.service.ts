import { repositories } from "../repositories/index.js";
import type { WarrantyStatusLookup } from "../repositories/types.js";
import type { WarrantyStatusLookupBody } from "../schemas/warranty-registration.schema.js";
import { NotFoundError } from "../utils/errors.js";
import { INVOICE_MAX_BYTES } from "./warranty.service.js";

// Registration itself: services/warranty-request.service.ts (multi-serial, confirmed by the admin).
export const DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const DOCUMENT_MAX_BYTES = INVOICE_MAX_BYTES;

export const warrantyRegistrationService = {
  /** Public status check by serial number (and optionally mobile number). */
  async lookupStatus(input: WarrantyStatusLookupBody): Promise<WarrantyStatusLookup> {
    const found = await repositories.warrantyRegistrations.findStatus(input.serialNumber.trim(), input.mobile);
    if (!found) throw new NotFoundError("Warranty");
    return found;
  },
};
