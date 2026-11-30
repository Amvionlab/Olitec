import { env } from "../config/env.js";
import { execute, query, queryOne } from "../db/pool.js";
import { INITIAL_MEDIA_SEED, migrateMediaTables } from "../db/migrate-media.js";
import { BadRequestError, NotFoundError } from "../utils/errors.js";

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
}

export interface UpdateMediaInput {
  type?: MediaType;
  title?: string;
  url?: string;
  source?: string;
  date?: string;
  excerpt?: string;
  badge?: string;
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
  }));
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

    if (env.dataSource !== "database") {
      const created: MediaItemDto = {
        id: String(mockNextId++),
        type,
        title,
        source,
        date,
        url,
        excerpt,
        badge,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      mockMediaItems = [created, ...mockMediaItems];
      return created;
    }

    await migrateMediaTables();

    const result = await execute(
      `INSERT INTO media_items (type, title, source, published_label, url, excerpt, badge)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [type, title, source, date, url, excerpt, badge],
    );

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
      const updated: MediaItemDto = {
        ...current,
        type: nextType,
        title: input.title !== undefined ? input.title.trim() || current.title : current.title,
        url: input.url !== undefined ? normalizeUrl(input.url) : current.url,
        source: input.source !== undefined ? input.source.trim() || "Editorial" : current.source,
        date: input.date !== undefined ? input.date.trim() || current.date : current.date,
        excerpt: input.excerpt !== undefined ? input.excerpt.trim() || current.excerpt : current.excerpt,
        badge: input.badge !== undefined ? input.badge.trim() || defaultBadgeFor(nextType, true) : current.badge,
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

    await execute(
      `UPDATE media_items
       SET type = ?, title = ?, source = ?, published_label = ?, url = ?, excerpt = ?, badge = ?
       WHERE id = ?`,
      [nextType, nextTitle, nextSource, nextDate, nextUrl, nextExcerpt, nextBadge, numericId],
    );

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
      return { deleted: true, id };
    }

    await migrateMediaTables();

    const numericId = parseNumericId(id);
    const result = await execute("DELETE FROM media_items WHERE id = ?", [numericId]);
    if (result.affectedRows === 0) {
      throw new NotFoundError("Media item");
    }
    return { deleted: true, id: String(numericId) };
  },
};
