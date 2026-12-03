import { env } from "../config/env.js";
import { execute, query, queryOne } from "../db/pool.js";
import { INITIAL_MEDIA_SEED, migrateMediaTables } from "../db/migrate-media.js";
import { BadRequestError, NotFoundError } from "../utils/errors.js";
import { decodeUpload, removeUpload, storeUpload, type UploadBody } from "../utils/uploads.js";
import { MEDIA_PICTURE_MAX_BYTES } from "../schemas/media.schema.js";

export type MediaType = "article" | "video" | "social";

export interface MediaItemDto {
  id: string;
  type: MediaType;
  title: string;
  source: string;
  date: string;
  url: string;
  excerpt: string;
  badge: string;
  /** Card picture, as a path under the API (e.g. /media/pictures/<file>.jpg), or null when none. */
  pictureUrl: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateMediaInput {
  type: MediaType;
  title: string;
  url: string;
  source?: string;
  date?: string;
  excerpt?: string;
  badge?: string;
  picture?: UploadBody;
}

export interface UpdateMediaInput {
  type?: MediaType;
  title?: string;
  url?: string;
  source?: string;
  date?: string;
  excerpt?: string;
  badge?: string;
  picture?: UploadBody;
  removePicture?: boolean;
}

// In-memory store used strictly when running with DATA_SOURCE=mock.
let mockMediaItems: MediaItemDto[] = [...INITIAL_MEDIA_SEED]
  .reverse()
  .map((item, idx) => ({
    id: String(INITIAL_MEDIA_SEED.length - idx),
    type: item.type,
    title: item.title,
    source: item.source,
    date: item.publishedLabel,
    url: item.url,
    excerpt: item.excerpt,
    badge: item.badge,
    pictureUrl: null,
  }));
const mockPictureKeys = new Map<string, string>();
let mockNextId = INITIAL_MEDIA_SEED.length + 1;

function defaultBadgeFor(type: MediaType, isEdit = false): string {
  if (type === "video") return isEdit ? "Video Tour" : "Video";
  if (type === "social") return "Social Update";
  return isEdit ? "Article" : "Press Release";
}

function defaultMonthYear(): string {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date());
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestError("Please enter a valid web URL starting with https:// or http://.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BadRequestError("Media URL must start with https:// or http://.");
  }
  return parsed.toString();
}

/** Public path of a stored picture (storage key "media/<file>"). */
function pictureUrlFor(key: string | null | undefined): string | null {
  return key ? `/media/pictures/${key.replace(/^media\//, "")}` : null;
}

/** Checks the picture by its bytes and stores it under uploads/media/; returns its storage key. */
async function savePicture(picture: UploadBody): Promise<string> {
  return storeUpload("media", decodeUpload(picture, "Picture", MEDIA_PICTURE_MAX_BYTES));
}

function parseNumericId(id: string): number {
  const cleaned = id.replace(/^[a-z_]+/, "").trim();
  const num = Number(cleaned);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new NotFoundError("Media item");
  }
  return num;
}

function mapRow(row: Record<string, any>): MediaItemDto {
  return {
    id: String(row.id),
    type: row.type as MediaType,
    title: row.title,
    source: row.source,
    date: row.published_label,
    url: row.url,
    excerpt: row.excerpt,
    badge: row.badge,
    pictureUrl: pictureUrlFor(row.picture_key),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
  };
}

export const mediaService = {
  async list(filter?: { type?: MediaType }): Promise<MediaItemDto[]> {
    if (env.dataSource !== "database") {
      return filter?.type
        ? mockMediaItems.filter((item) => item.type === filter.type)
        : [...mockMediaItems];
    }

    await migrateMediaTables();

    const params: unknown[] = [];
    let sql = "SELECT * FROM media_items";
    if (filter?.type) {
      sql += " WHERE type = ?";
      params.push(filter.type);
    }
    sql += " ORDER BY id DESC";

    const rows = await query<Record<string, any>>(sql, params);
    return rows.map(mapRow);
  },

  async create(input: CreateMediaInput): Promise<MediaItemDto> {
    const title = input.title.trim();
    if (!title) throw new BadRequestError("Headline title is required.");
    const url = normalizeUrl(input.url);
    const type: MediaType = input.type;
    const source = input.source?.trim() || "Web Publication";
    const date = input.date?.trim() || defaultMonthYear();
    const excerpt = input.excerpt?.trim() || "Published by Olitec corporate communications.";
    const badge = input.badge?.trim() || defaultBadgeFor(type, false);
    const pictureKey = input.picture ? await savePicture(input.picture) : null;

    if (env.dataSource !== "database") {
      const id = String(mockNextId++);
      if (pictureKey) mockPictureKeys.set(id, pictureKey);
      const created: MediaItemDto = {
        id,
        type,
        title,
        source,
        date,
        url,
        excerpt,
        badge,
        pictureUrl: pictureUrlFor(pictureKey),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockMediaItems = [created, ...mockMediaItems];
      return created;
    }

    let result;
    try {
      await migrateMediaTables();
      result = await execute(
        `INSERT INTO media_items (type, title, source, published_label, url, excerpt, badge, picture_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [type, title, source, date, url, excerpt, badge, pictureKey],
      );
    } catch (error) {
      if (pictureKey) await removeUpload(pictureKey);
      throw error;
    }

    const row = await queryOne<Record<string, any>>(
      "SELECT * FROM media_items WHERE id = ?",
      [result.insertId],
    );
    if (!row) throw new NotFoundError("Media item");
    return mapRow(row);
  },

  async update(id: string, input: UpdateMediaInput): Promise<MediaItemDto> {
    if (env.dataSource !== "database") {
      const idx = mockMediaItems.findIndex((item) => item.id === id);
      if (idx === -1) throw new NotFoundError("Media item");
      const current = mockMediaItems[idx];
      const nextType = input.type ?? current.type;
      const oldKey = mockPictureKeys.get(id) ?? null;
      let nextKey = oldKey;
      if (input.picture) nextKey = await savePicture(input.picture);
      else if (input.removePicture) nextKey = null;
      if (oldKey && oldKey !== nextKey) await removeUpload(oldKey);
      if (nextKey) mockPictureKeys.set(id, nextKey);
      else mockPictureKeys.delete(id);
      const updated: MediaItemDto = {
        ...current,
        type: nextType,
        title: input.title !== undefined ? input.title.trim() || current.title : current.title,
        url: input.url !== undefined ? normalizeUrl(input.url) : current.url,
        source: input.source !== undefined ? input.source.trim() || "Editorial" : current.source,
        date: input.date !== undefined ? input.date.trim() || current.date : current.date,
        excerpt: input.excerpt !== undefined ? input.excerpt.trim() || current.excerpt : current.excerpt,
        badge: input.badge !== undefined ? input.badge.trim() || defaultBadgeFor(nextType, true) : current.badge,
        pictureUrl: pictureUrlFor(nextKey),
        updatedAt: new Date().toISOString(),
      };
      mockMediaItems[idx] = updated;
      return updated;
    }

    await migrateMediaTables();

    const numericId = parseNumericId(id);
    const existing = await queryOne<Record<string, any>>(
      "SELECT * FROM media_items WHERE id = ?",
      [numericId],
    );
    if (!existing) throw new NotFoundError("Media item");

    const nextType: MediaType = input.type ?? existing.type;
    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) throw new BadRequestError("Headline title cannot be empty.");
    const nextUrl = input.url !== undefined ? normalizeUrl(input.url) : existing.url;
    const nextSource = input.source !== undefined ? input.source.trim() || "Editorial" : existing.source;
    const nextDate = input.date !== undefined ? input.date.trim() || existing.published_label : existing.published_label;
    const nextExcerpt = input.excerpt !== undefined ? input.excerpt.trim() || existing.excerpt : existing.excerpt;
    const nextBadge =
      input.badge !== undefined ? input.badge.trim() || defaultBadgeFor(nextType, true) : existing.badge;

    const oldKey: string | null = existing.picture_key ?? null;
    let nextKey = oldKey;
    if (input.picture) nextKey = await savePicture(input.picture);
    else if (input.removePicture) nextKey = null;

    try {
      await execute(
        `UPDATE media_items
         SET type = ?, title = ?, source = ?, published_label = ?, url = ?, excerpt = ?, badge = ?, picture_key = ?
         WHERE id = ?`,
        [nextType, nextTitle, nextSource, nextDate, nextUrl, nextExcerpt, nextBadge, nextKey, numericId],
      );
    } catch (error) {
      if (nextKey && nextKey !== oldKey) await removeUpload(nextKey);
      throw error;
    }
    // The old picture file goes only once the row no longer points to it.
    if (oldKey && oldKey !== nextKey) await removeUpload(oldKey);

    const updated = await queryOne<Record<string, any>>(
      "SELECT * FROM media_items WHERE id = ?",
      [numericId],
    );
    if (!updated) throw new NotFoundError("Media item");
    return mapRow(updated);
  },

  async remove(id: string): Promise<{ deleted: true; id: string }> {
    if (env.dataSource !== "database") {
      const before = mockMediaItems.length;
      mockMediaItems = mockMediaItems.filter((item) => item.id !== id);
      if (mockMediaItems.length === before) throw new NotFoundError("Media item");
      const key = mockPictureKeys.get(id);
      if (key) await removeUpload(key);
      mockPictureKeys.delete(id);
      return { deleted: true, id };
    }

    await migrateMediaTables();

    const numericId = parseNumericId(id);
    const row = await queryOne<Record<string, any>>("SELECT picture_key FROM media_items WHERE id = ?", [numericId]);
    const result = await execute("DELETE FROM media_items WHERE id = ?", [numericId]);
    if (result.affectedRows === 0) {
      throw new NotFoundError("Media item");
    }
    if (row?.picture_key) await removeUpload(row.picture_key);
    return { deleted: true, id: String(numericId) };
  },
};
