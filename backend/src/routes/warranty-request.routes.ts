import { createReadStream } from "node:fs";
import type { FastifyPluginAsync } from "fastify";
import { requireAdmin } from "../middleware/auth.js";
import {
  MAX_UNITS,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  warrantyRequestService,
  type CreateWarrantyRequestInput,
} from "../services/warranty-request.service.js";
import { ok, okWritten } from "../utils/api-response.js";
import { rateLimit } from "../utils/rate-limit.js";
import { uploadSchema } from "../utils/uploads.js";
import { emailSchema, mobileSchema, nameSchema } from "../schemas/common.schema.js";

const photo = uploadSchema(PHOTO_TYPES, PHOTO_MAX_BYTES);
const address = {
  type: "object",
  required: ["state", "pincode", "city", "address"],
  additionalProperties: false,
  properties: {
    state: { type: "string", minLength: 2, maxLength: 80 },
    pincode: { type: "string", pattern: "^[1-9][0-9]{5}$" },
    city: { type: "string", minLength: 2, maxLength: 100 },
    address: { type: "string", minLength: 5, maxLength: 500 },
  },
} as const;

const createSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: [
      "customerName", "mobile", "email", "customerAddress", "items",
      "installationDate", "installerName", "installerContact", "installerAddress", "installationPhoto",
    ],
    properties: {
      customerName: nameSchema,
      mobile: mobileSchema,
      email: emailSchema,
      customerAddress: address,
      items: {
        type: "array",
        minItems: 1,
        maxItems: MAX_UNITS,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["serialNumber", "serialPhoto"],
          properties: { serialNumber: { type: "string", minLength: 3, maxLength: 40 }, serialPhoto: photo },
        },
      },
      installationDate: { type: "string", format: "date" },
      installerName: { type: "string", minLength: 2, maxLength: 150 },
      installerContact: { type: "string", minLength: 10, maxLength: 15 },
      installerAddress: address,
      installationPhoto: photo,
    },
  },
} as const;

/** Public: the warranty registration form (no account needed), rate limited per IP. */
export const publicWarrantyRequestRoutes: FastifyPluginAsync = async (app) => {
  app.post<{ Body: { serialNumber: string } }>(
    "/serial-lookup",
    {
      schema: {
        body: {
          type: "object",
          required: ["serialNumber"],
          additionalProperties: false,
          properties: { serialNumber: { type: "string", minLength: 1, maxLength: 40 } },
        },
      },
      preValidation: [rateLimit("warranty-serial-lookup", 60, 600_000)],
    },
    async (request) => ok(await warrantyRequestService.lookupSerial(request.body.serialNumber)),
  );

  app.post<{ Body: CreateWarrantyRequestInput }>(
    "/",
    {
      schema: createSchema,
      preValidation: [rateLimit("warranty-request", 10, 600_000)],
      // Photos are resized in the browser (about 0.3–1 MB each); this allows 11 photos at the 5 MB maximum.
      bodyLimit: 80 * 1024 * 1024,
    },
    async (request, reply) => reply.status(201).send(okWritten(await warrantyRequestService.create(request.body))),
  );
};

/** Public: the video shown on /qr/video-demo1 and /qr/feedback1 (url is null until the admin sets it). */
export const qrRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { code: string } }>(
    "/:code",
    { schema: { params: { type: "object", required: ["code"], properties: { code: { type: "string", pattern: "^[a-z0-9-]{1,40}$" } } } } },
    async (request) => ok(await warrantyRequestService.qrVideo(request.params.code)),
  );
};

const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "integer", minimum: 1 } },
} as const;

/** Admin: review warranty registrations and set the warranty-card videos. */
export const adminWarrantyRequestRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("preHandler", requireAdmin());

  app.get<{ Querystring: { status?: string; q?: string } }>("/warranty-requests", async (request) =>
    ok(await warrantyRequestService.list(request.query)),
  );

  app.get<{ Params: { id: number } }>("/warranty-requests/:id", { schema: { params: idParams } }, async (request) =>
    ok(await warrantyRequestService.get(request.params.id)),
  );

  app.get<{ Params: { id: number; fileId: number } }>(
    "/warranty-requests/:id/files/:fileId",
    {
      schema: {
        params: {
          type: "object",
          required: ["id", "fileId"],
          properties: { id: { type: "integer", minimum: 1 }, fileId: { type: "integer", minimum: 1 } },
        },
      },
    },
    async (request, reply) => {
      const file = await warrantyRequestService.file(request.params.id, request.params.fileId);
      reply.header("Content-Type", file.mimeType);
      reply.header("Cache-Control", "private, max-age=3600");
      reply.header("Content-Disposition", `inline; filename="${file.fileName.replace(/[^\w.\-]/g, "_")}"`);
      return reply.send(createReadStream(file.path));
    },
  );

  app.post<{ Params: { id: number }; Body: { remark?: string } }>(
    "/warranty-requests/:id/approve",
    {
      schema: {
        params: idParams,
        body: { type: ["object", "null"], additionalProperties: false, properties: { remark: { type: "string", maxLength: 500 } } },
      },
    },
    async (request) => ok(await warrantyRequestService.approve(request.params.id, request.user!.id, request.body?.remark)),
  );

  app.post<{ Params: { id: number }; Body: { remark: string } }>(
    "/warranty-requests/:id/reject",
    {
      schema: {
        params: idParams,
        body: {
          type: "object",
          required: ["remark"],
          additionalProperties: false,
          properties: { remark: { type: "string", minLength: 3, maxLength: 500 } },
        },
      },
    },
    async (request) => ok(await warrantyRequestService.reject(request.params.id, request.user!.id, request.body.remark)),
  );

  app.get("/qr-videos", async () => ok(await warrantyRequestService.qrVideos()));

  app.put<{ Params: { code: string }; Body: { url: string } }>(
    "/qr-videos/:code",
    {
      schema: {
        params: { type: "object", required: ["code"], properties: { code: { type: "string", pattern: "^[a-z0-9-]{1,40}$" } } },
        body: { type: "object", required: ["url"], additionalProperties: false, properties: { url: { type: "string", maxLength: 255 } } },
      },
    },
    async (request) => ok(await warrantyRequestService.updateQrVideo(request.params.code, request.body.url)),
  );
};
