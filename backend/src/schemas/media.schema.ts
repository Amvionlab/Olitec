import { uploadSchema } from "../utils/uploads.js";

/** Card picture: JPG, PNG or WebP up to 5 MB. */
export const MEDIA_PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MEDIA_PICTURE_MAX_BYTES = 5 * 1024 * 1024;
const pictureSchema = uploadSchema(MEDIA_PICTURE_TYPES, MEDIA_PICTURE_MAX_BYTES);

export const mediaIdParamSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: {
      id: { type: "string", minLength: 1, maxLength: 64 },
    },
  },
} as const;

export const listMediaSchema = {
  querystring: {
    type: "object",
    additionalProperties: false,
    properties: {
      type: { type: "string", enum: ["article", "video", "social"] },
    },
  },
} as const;

export const createMediaSchema = {
  body: {
    type: "object",
    additionalProperties: false,
    required: ["type", "title", "url"],
    properties: {
      type: { type: "string", enum: ["article", "video", "social"] },
      title: { type: "string", minLength: 2, maxLength: 255 },
      url: { type: "string", minLength: 8, maxLength: 1000 },
      source: { type: "string", maxLength: 120 },
      date: { type: "string", maxLength: 80 },
      excerpt: { type: "string", maxLength: 2000 },
      badge: { type: "string", maxLength: 80 },
      picture: pictureSchema,
    },
  },
} as const;

export const updateMediaSchema = {
  params: mediaIdParamSchema.params,
  body: {
    type: "object",
    additionalProperties: false,
    properties: {
      type: { type: "string", enum: ["article", "video", "social"] },
      title: { type: "string", minLength: 2, maxLength: 255 },
      url: { type: "string", minLength: 8, maxLength: 1000 },
      source: { type: "string", maxLength: 120 },
      date: { type: "string", maxLength: 80 },
      excerpt: { type: "string", maxLength: 2000 },
      badge: { type: "string", maxLength: 80 },
      picture: pictureSchema,
      removePicture: { type: "boolean" },
    },
  },
} as const;

export const mediaPictureSchema = {
  params: {
    type: "object",
    required: ["file"],
    properties: {
      file: { type: "string", pattern: "^[a-f0-9]{32}\\.(jpg|png|webp)$" },
    },
  },
} as const;
