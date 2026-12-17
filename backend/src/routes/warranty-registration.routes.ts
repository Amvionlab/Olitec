import type { FastifyPluginAsync } from "fastify";
import { warrantyRegistrationController } from "../controllers/warranty-registration.controller.js";
import { rateLimit } from "../utils/rate-limit.js";
import { warrantyStatusLookupSchema, type WarrantyStatusLookupBody } from "../schemas/warranty-registration.schema.js";

// The registration form itself is in warranty-request.routes.ts (multi-serial, confirmed by the admin).
export const warrantyRegistrationRoutes: FastifyPluginAsync = async (app) => {
  // Public status check for /warranty-status. POST keeps the mobile number out of URLs and access logs;
  // the rate limit slows down guessing serial/mobile pairs.
  app.post<{ Body: WarrantyStatusLookupBody }>(
    "/status",
    { schema: warrantyStatusLookupSchema, preValidation: [rateLimit("warranty-status", 20, 600_000)] },
    warrantyRegistrationController.lookupStatus,
  );
};
