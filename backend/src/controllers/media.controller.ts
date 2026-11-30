import type { FastifyReply, FastifyRequest } from "fastify";
import {
  mediaService,
  type CreateMediaInput,
  type MediaType,
  type UpdateMediaInput,
} from "../services/media.service.js";
import { ok, okWritten } from "../utils/api-response.js";

export const mediaController = {
  async list(request: FastifyRequest<{ Querystring: { type?: MediaType } }>) {
    const items = await mediaService.list(request.query);
    return ok(items);
  },

  async create(request: FastifyRequest<{ Body: CreateMediaInput }>, reply: FastifyReply) {
    const item = await mediaService.create(request.body);
    return reply.status(201).send(okWritten(item));
  },

  async update(request: FastifyRequest<{ Params: { id: string }; Body: UpdateMediaInput }>) {
    const item = await mediaService.update(request.params.id, request.body);
    return okWritten(item);
  },

  async remove(request: FastifyRequest<{ Params: { id: string } }>) {
    const result = await mediaService.remove(request.params.id);
    return okWritten(result);
  },
};
