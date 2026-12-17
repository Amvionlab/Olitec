import type { FastifyRequest } from "fastify";
import type { WarrantyStatusLookupBody } from "../schemas/warranty-registration.schema.js";
import { warrantyRegistrationService } from "../services/warranty-registration.service.js";
import { ok } from "../utils/api-response.js";

export const warrantyRegistrationController = {
  async lookupStatus(request: FastifyRequest<{ Body: WarrantyStatusLookupBody }>) {
    return ok(await warrantyRegistrationService.lookupStatus(request.body));
  },
};
