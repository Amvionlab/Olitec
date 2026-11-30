import type { FastifyPluginAsync } from "fastify";
import { mediaController } from "../controllers/media.controller.js";
import { requireAdmin } from "../middleware/auth.js";
import {
  createMediaSchema,
  listMediaSchema,
  mediaIdParamSchema,
  updateMediaSchema,
} from "../schemas/media.schema.js";
import type { CreateMediaInput, MediaType, UpdateMediaInput } from "../services/media.service.js";

export const mediaRoutes: FastifyPluginAsync = async (app) => {
  // Public media listing
  app.get<{ Querystring: { type?: MediaType } }>("/", { schema: listMediaSchema }, mediaController.list);

  // Admin CRUD endpoints
  app.post<{ Body: CreateMediaInput }>(
    "/",
    { preHandler: requireAdmin(), schema: createMediaSchema },
    mediaController.create,
  );
  app.patch<{ Params: { id: string }; Body: UpdateMediaInput }>(
    "/:id",
    { preHandler: requireAdmin(), schema: updateMediaSchema },
    mediaController.update,
  );
  app.put<{ Params: { id: string }; Body: UpdateMediaInput }>(
    "/:id",
    { preHandler: requireAdmin(), schema: updateMediaSchema },
    mediaController.update,
  );
  app.delete<{ Params: { id: string } }>(
    "/:id",
    { preHandler: requireAdmin(), schema: mediaIdParamSchema },
    mediaController.remove,
  );
};
