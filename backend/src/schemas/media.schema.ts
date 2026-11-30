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
    },
  },
} as const;
