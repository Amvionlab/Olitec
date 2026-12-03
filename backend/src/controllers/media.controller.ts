import type { FastifyReply, FastifyRequest } from "fastify";
import {
  mediaService,
  type CreateMediaInput,
  type MediaType,
  type UpdateMediaInput,
} from "../services/media.service.js";
import { ok, okWritten } from "../utils/api-response.js";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { uploadsDir } from "../utils/uploads.js";

const PICTURE_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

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

  /** Serves a card picture. Names are random, so a picture never changes once stored. */
  async picture(request: FastifyRequest<{ Params: { file: string } }>, reply: FastifyReply) {
    const filePath = path.join(uploadsDir, "media", request.params.file);
    try {
      if (!(await stat(filePath)).isFile()) throw new Error("missing");
    } catch {
      return reply.status(404).send({ success: false, error: { code: "NOT_FOUND", message: "Picture not found" } });
    }
    const ext = path.extname(filePath).slice(1).toLowerCase();
    reply.header("content-type", PICTURE_TYPES[ext] ?? "application/octet-stream");
    reply.header("cache-control", "public, max-age=31536000, immutable");
    reply.header("x-content-type-options", "nosniff");
    return reply.send(createReadStream(filePath));
  },

  async remove(request: FastifyRequest<{ Params: { id: string } }>) {
    const result = await mediaService.remove(request.params.id);
    return okWritten(result);
  },
};
