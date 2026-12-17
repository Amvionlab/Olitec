import type { FastifyPluginAsync } from "fastify";
import { locationService } from "../services/location.service.js";
import { ok } from "../utils/api-response.js";

/** Public address data for the State → Pincode → City dropdowns. Static data, so browsers may cache it. */
export const locationRoutes: FastifyPluginAsync = async (app) => {
  app.get("/states", async (_request, reply) => {
    reply.header("Cache-Control", "public, max-age=86400");
    return ok(await locationService.states());
  });

  app.get<{ Querystring: { state: string } }>(
    "/pincodes",
    {
      schema: {
        querystring: {
          type: "object",
          required: ["state"],
          properties: { state: { type: "string", minLength: 2, maxLength: 80 } },
        },
      },
    },
    async (request, reply) => {
      reply.header("Cache-Control", "public, max-age=86400");
      return ok(await locationService.pincodes(request.query.state));
    },
  );

  app.get<{ Params: { pincode: string } }>(
    "/pincodes/:pincode",
    {
      schema: {
        params: {
          type: "object",
          required: ["pincode"],
          properties: { pincode: { type: "string", pattern: "^[1-9][0-9]{5}$" } },
        },
      },
    },
    async (request, reply) => {
      reply.header("Cache-Control", "public, max-age=86400");
      return ok(await locationService.lookup(request.params.pincode));
    },
  );
};
