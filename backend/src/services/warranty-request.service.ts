import path from "node:path";
import type { PoolConnection } from "mysql2/promise";
import { execute, query, queryOne, withTransaction } from "../db/pool.js";
import { QR_VIDEOS, migrateWarrantyRequestTables } from "../db/migrate-warranty-requests.js";
import { BusinessRuleError, ConflictError, NotFoundError } from "../utils/errors.js";
import { decodeUpload, removeUpload, storeUpload, uploadsDir, type UploadBody, type UploadFile } from "../utils/uploads.js";
import { locationService } from "./location.service.js";
import { warrantyRequestMail, type RequestMailData } from "./warranty-request-mail.js";

/**
 * Warranty registration (Olitec web support sheet, December 2026).
 *
 * Public form: customer details, one or more serial numbers (product type and model come from the
 * serial-number master), installation details within 60 days, and photos. It is saved as Pending.
 * The admin checks it and confirms: one row per unit is then created in `warranties`, which the
 * Warranty Status page and the admin warranty desk already read.
 */

type Row = Record<string, any>;

export const MAX_UNITS = 10;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const INSTALLATION_WINDOW_DAYS = 60;
const SERIAL_PATTERN = /^[A-Z0-9][A-Z0-9\-/]{2,39}$/;

export interface AddressInput {
  state: string;
  pincode: string;
  city: string;
  address: string;
}

export interface CreateWarrantyRequestInput {
  customerName: string;
  mobile: string;
  email: string;
  customerAddress: AddressInput;
  items: { serialNumber: string; serialPhoto: UploadBody }[];
  installationDate: string;
  installerName: string;
  installerContact: string;
  installerAddress: AddressInput;
  installationPhoto: UploadBody;
}

const normaliseSerial = (value: string) => value.trim().toUpperCase().replace(/\s+/g, "");

/** Today's date in India (YYYY-MM-DD), so "today" matches what the customer sees. */
function todayIst(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function warrantyEnd(start: string, months: number): string {
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

const isoDate = (value: unknown) =>
  value instanceof Date ? new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null;

function formatAddress(a: { address: string; city: string; state: string; pincode: string }) {
  return `${a.address}, ${a.city}, ${a.state} - ${a.pincode}`;
}

export interface SerialLookup {
  serialNumber: string;
  productId: number;
  productType: string;
  phase: string | null;
  model: string;
  productName: string;
  warrantyMonths: number | null;
}

async function findSerial(serial: string, db?: PoolConnection): Promise<SerialLookup> {
  const row = await queryOne<Row>(
    `SELECT sn.serial_number, p.id AS product_id, p.category, p.phase, p.model_number, p.name, p.warranty_months
       FROM serial_numbers sn JOIN products p ON p.id = sn.product_id
      WHERE UPPER(sn.serial_number) = ? LIMIT 1`,
    [serial],
    db,
  );
  if (!row) {
    throw new BusinessRuleError(`Serial number ${serial} is not in Olitec's records. Please check the label on the product.`);
  }
  if (await queryOne("SELECT id FROM warranties WHERE UPPER(serial_number) = ? LIMIT 1", [serial], db)) {
    throw new ConflictError(`Serial number ${serial} already has a registered warranty.`);
  }
  if (await queryOne("SELECT id FROM warranty_request_items WHERE serial_key = ? LIMIT 1", [serial], db)) {
    throw new ConflictError(`Serial number ${serial} has already been submitted and is waiting for confirmation.`);
  }
  return {
    serialNumber: row.serial_number,
    productId: Number(row.product_id),
    productType: row.category,
    phase: row.phase ?? null,
    model: row.model_number,
    productName: row.name,
    warrantyMonths: row.warranty_months === null ? null : Number(row.warranty_months),
  };
}

async function checkAddress(label: string, a: AddressInput): Promise<AddressInput> {
  const clean = { state: a.state.trim(), pincode: a.pincode.trim(), city: a.city.trim(), address: a.address.trim().replace(/\s+/g, " ") };
  if (!(await locationService.isValidAddress(clean.state, clean.pincode, clean.city))) {
    throw new BusinessRuleError(`${label}: the state, pincode and city do not match. Please choose them again.`);
  }
  return clean;
}

function toMailData(req: Row, items: Row[]): RequestMailData {
  return {
    requestNumber: req.request_number,
    customerName: req.customer_name,
    email: req.email,
    mobile: req.mobile,
    address: formatAddress(req as never),
    installationDate: isoDate(req.installation_date)!,
    installerName: req.installer_name,
    installerContact: req.installer_contact,
    items: items.map((i) => ({
      serial: i.serial_number,
      model: i.product_model,
      type: i.product_type,
      warrantyNumber: i.warranty_number ?? null,
      validUntil: i.valid_until ?? null,
    })),
    remark: req.admin_remark,
  };
}

function toRequestSummary(row: Row) {
  return {
    id: Number(row.id),
    requestNumber: row.request_number,
    customerName: row.customer_name,
    mobile: row.mobile,
    email: row.email,
    city: row.city,
    state: row.state,
    installationDate: isoDate(row.installation_date),
    installerName: row.installer_name,
    status: row.status as "pending" | "approved" | "rejected",
    units: Number(row.units ?? 0),
    serials: row.serials ? String(row.serials).split(",") : [],
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
  };
}

export const warrantyRequestService = {
  /** Public: product details for a serial number typed in the form (all on one line). */
  async lookupSerial(serialNumber: string): Promise<SerialLookup> {
    await migrateWarrantyRequestTables();
    const serial = normaliseSerial(serialNumber);
    if (!SERIAL_PATTERN.test(serial)) throw new BusinessRuleError("Please enter a valid serial number.");
    return findSerial(serial);
  },

  async create(input: CreateWarrantyRequestInput) {
    await migrateWarrantyRequestTables();

    const customerName = input.customerName.trim().replace(/\s+/g, " ");
    const email = input.email.trim().toLowerCase();
    const mobile = input.mobile.replace(/\D/g, "");
    const installerContact = input.installerContact.replace(/\D/g, "");
    if (!/^[6-9]\d{9}$/.test(mobile)) throw new BusinessRuleError("Please enter a valid 10-digit mobile number.");
    if (!/^\d{10,12}$/.test(installerContact)) throw new BusinessRuleError("Please enter a valid installer contact number.");

    const today = todayIst();
    const earliest = addDays(today, -INSTALLATION_WINDOW_DAYS);
    if (input.installationDate > today) throw new BusinessRuleError("Installation date cannot be in the future.");
    if (input.installationDate < earliest) {
      throw new BusinessRuleError(`Warranty must be registered within ${INSTALLATION_WINDOW_DAYS} days of installation.`);
    }

    const customerAddress = await checkAddress("Install address", input.customerAddress);
    const installerAddress = await checkAddress("Installer address", input.installerAddress);

    if (input.items.length < 1 || input.items.length > MAX_UNITS) {
      throw new BusinessRuleError(`Add between 1 and ${MAX_UNITS} serial numbers.`);
    }
    const serials = input.items.map((i) => normaliseSerial(i.serialNumber));
    if (new Set(serials).size !== serials.length) throw new BusinessRuleError("The same serial number is entered twice.");
    for (const s of serials) if (!SERIAL_PATTERN.test(s)) throw new BusinessRuleError(`Serial number ${s} is not valid.`);
    const products: SerialLookup[] = [];
    for (const s of serials) products.push(await findSerial(s));

    // Photos are checked by their bytes, written to disk, and removed again if saving fails.
    const installationPhoto = decodeUpload(input.installationPhoto, "Installation photo", PHOTO_MAX_BYTES);
    const serialPhotos = input.items.map((i, n) => decodeUpload(i.serialPhoto, `Serial number photo ${n + 1}`, PHOTO_MAX_BYTES));
    const folder = `warranty-requests/${today.slice(0, 7)}`;
    const stored: string[] = [];
    const save = async (file: UploadFile) => {
      const key = await storeUpload(folder, file);
      stored.push(key);
      return key;
    };

    try {
      const installationKey = await save(installationPhoto);
      const serialKeys: string[] = [];
      for (const photo of serialPhotos) serialKeys.push(await save(photo));

      const requestId = await withTransaction(async (db) => {
        const result = await execute(
          `INSERT INTO warranty_requests
             (request_number, customer_name, mobile, email, state, pincode, city, address, installation_date,
              installer_name, installer_contact, installer_state, installer_pincode, installer_city, installer_address)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            `TMP-${Date.now()}-${Math.floor(Math.random() * 1e6)}`.slice(0, 20),
            customerName, mobile, email,
            customerAddress.state, customerAddress.pincode, customerAddress.city, customerAddress.address,
            input.installationDate,
            input.installerName.trim().replace(/\s+/g, " "), installerContact,
            installerAddress.state, installerAddress.pincode, installerAddress.city, installerAddress.address,
          ],
          db,
        );
        const id = result.insertId;
        await execute("UPDATE warranty_requests SET request_number = ? WHERE id = ?", [`WRG-${today.slice(0, 4)}-${String(id).padStart(5, "0")}`, id], db);

        await execute(
          `INSERT INTO warranty_request_files (request_id, kind, storage_key, original_file_name, mime_type, size_bytes)
           VALUES (?, 'installation', ?, ?, ?, ?)`,
          [id, installationKey, installationPhoto.originalFileName, installationPhoto.mimeType, installationPhoto.sizeBytes],
          db,
        );
        for (let n = 0; n < products.length; n++) {
          const p = products[n];
          // Checked again inside the transaction; the unique serial_key also stops two submissions racing.
          await findSerial(normaliseSerial(p.serialNumber), db);
          const item = await execute(
            `INSERT INTO warranty_request_items (request_id, serial_number, serial_key, product_id, product_type, product_model, product_name)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [id, p.serialNumber, normaliseSerial(p.serialNumber), p.productId, p.productType, p.model, p.productName],
            db,
          );
          await execute(
            `INSERT INTO warranty_request_files (request_id, item_id, kind, storage_key, original_file_name, mime_type, size_bytes)
             VALUES (?, ?, 'serial', ?, ?, ?, ?)`,
            [id, item.insertId, serialKeys[n], serialPhotos[n].originalFileName, serialPhotos[n].mimeType, serialPhotos[n].sizeBytes],
            db,
          );
        }
        return id;
      });

      const req = (await queryOne<Row>("SELECT * FROM warranty_requests WHERE id = ?", [requestId]))!;
      const items = await query<Row>("SELECT * FROM warranty_request_items WHERE request_id = ? ORDER BY id", [requestId]);
      const mail = toMailData(req, items);
      void warrantyRequestMail.submittedToAdmin(mail);
      void warrantyRequestMail.submittedToCustomer(mail);

      return {
        requestNumber: req.request_number as string,
        status: "pending" as const,
        items: items.map((i) => ({ serialNumber: i.serial_number, model: i.product_model, productType: i.product_type })),
      };
    } catch (error) {
      await Promise.all(stored.map(removeUpload));
      if ((error as { code?: string }).code === "ER_DUP_ENTRY") {
        throw new ConflictError("One of these serial numbers has just been submitted. Please check and try again.");
      }
      throw error;
    }
  },

  // ---------------------------------------------------------------- admin

  async list(filter: { status?: string; q?: string }) {
    await migrateWarrantyRequestTables();
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter.status && ["pending", "approved", "rejected"].includes(filter.status)) {
      where.push("r.status = ?");
      params.push(filter.status);
    }
    if (filter.q?.trim()) {
      const like = `%${filter.q.trim()}%`;
      where.push(`(r.request_number LIKE ? OR r.customer_name LIKE ? OR r.mobile LIKE ? OR r.email LIKE ?
                  OR EXISTS (SELECT 1 FROM warranty_request_items s WHERE s.request_id = r.id AND s.serial_number LIKE ?))`);
      params.push(like, like, like, like, like);
    }
    const rows = await query<Row>(
      `SELECT r.*, COUNT(i.id) AS units, GROUP_CONCAT(i.serial_number ORDER BY i.id) AS serials
         FROM warranty_requests r LEFT JOIN warranty_request_items i ON i.request_id = r.id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        GROUP BY r.id ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 500`,
      params,
    );
    const counts = await query<Row>("SELECT status, COUNT(*) AS n FROM warranty_requests GROUP BY status");
    return {
      items: rows.map(toRequestSummary),
      counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])) as Record<string, number>,
    };
  },

  async get(id: number) {
    await migrateWarrantyRequestTables();
    const req = await queryOne<Row>("SELECT * FROM warranty_requests WHERE id = ?", [id]);
    if (!req) throw new NotFoundError("Warranty registration");
    const items = await query<Row>(
      `SELECT i.*, w.end_date AS valid_until, w.status AS warranty_status
         FROM warranty_request_items i LEFT JOIN warranties w ON w.id = i.warranty_id
        WHERE i.request_id = ? ORDER BY i.id`,
      [id],
    );
    const files = await query<Row>("SELECT id, item_id, kind, original_file_name, mime_type, size_bytes FROM warranty_request_files WHERE request_id = ? ORDER BY id", [id]);
    return {
      ...toRequestSummary({ ...req, units: items.length, serials: items.map((i) => i.serial_number).join(",") }),
      customerAddress: { state: req.state, pincode: req.pincode, city: req.city, address: req.address },
      installerContact: req.installer_contact,
      installerAddress: { state: req.installer_state, pincode: req.installer_pincode, city: req.installer_city, address: req.installer_address },
      adminRemark: req.admin_remark,
      reviewedAt: req.reviewed_at instanceof Date ? req.reviewed_at.toISOString() : req.reviewed_at,
      items: items.map((i) => ({
        id: Number(i.id),
        serialNumber: i.serial_number,
        productType: i.product_type,
        model: i.product_model,
        productName: i.product_name,
        warrantyNumber: i.warranty_number,
        validUntil: isoDate(i.valid_until),
        photoId: files.find((f) => f.kind === "serial" && Number(f.item_id) === Number(i.id))?.id ?? null,
      })),
      installationPhotoId: files.find((f) => f.kind === "installation")?.id ?? null,
    };
  },

  /** Admin-only file download: returns the absolute path and type of one uploaded photo. */
  async file(requestId: number, fileId: number) {
    const row = await queryOne<Row>("SELECT storage_key, mime_type, original_file_name FROM warranty_request_files WHERE id = ? AND request_id = ?", [fileId, requestId]);
    if (!row) throw new NotFoundError("File");
    const full = path.resolve(uploadsDir, row.storage_key);
    if (!full.startsWith(uploadsDir + path.sep)) throw new NotFoundError("File");
    return { path: full, mimeType: row.mime_type as string, fileName: row.original_file_name as string };
  },

  /** Confirms the registration: one active warranty per unit, starting on the installation date. */
  async approve(id: number, adminId: number, remark?: string) {
    await migrateWarrantyRequestTables();
    const result = await withTransaction(async (db) => {
      const req = await queryOne<Row>("SELECT * FROM warranty_requests WHERE id = ? FOR UPDATE", [id], db);
      if (!req) throw new NotFoundError("Warranty registration");
      if (req.status !== "pending") throw new BusinessRuleError(`This registration is already ${req.status}.`);
      const items = await query<Row>("SELECT * FROM warranty_request_items WHERE request_id = ? ORDER BY id", [id], db);
      const start = isoDate(req.installation_date)!;
      const user = await queryOne<Row>("SELECT id FROM users WHERE email = ? OR mobile = ? LIMIT 1", [req.email, req.mobile], db).catch(() => undefined);

      for (const item of items) {
        if (await queryOne("SELECT id FROM warranties WHERE UPPER(serial_number) = ? LIMIT 1", [item.serial_key], db)) {
          throw new ConflictError(`Serial number ${item.serial_number} already has a warranty.`);
        }
        const product = item.product_id
          ? await queryOne<Row>("SELECT warranty_months FROM products WHERE id = ?", [item.product_id], db)
          : undefined;
        const months = Number(product?.warranty_months);
        if (!months) {
          throw new BusinessRuleError(
            `The warranty period for ${item.product_model} is not set. Enter it in Product Master, then confirm this registration.`,
          );
        }
        const end = warrantyEnd(start, months);
        const inserted = await execute(
          `INSERT INTO warranties (
             warranty_number, user_id, customer_name, email, mobile, installation_address, product_id, product_model,
             serial_number, purchase_date, installation_date, dealer_name, dealer_contact, status, start_date, end_date,
             admin_remark, reviewed_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, NOW())`,
          [
            `TMP-${item.id}-${Date.now()}`,
            user?.id ?? null,
            req.customer_name, req.email, req.mobile,
            formatAddress(req as never),
            item.product_id, item.product_model, item.serial_number,
            start, start,
            req.installer_name, req.installer_contact,
            start, end,
            `Confirmed from registration ${req.request_number}${remark ? `: ${remark}` : ""}`.slice(0, 500),
          ],
          db,
        );
        const warrantyNumber = `WR-${start.slice(0, 4)}-${String(inserted.insertId).padStart(6, "0")}`;
        await execute("UPDATE warranties SET warranty_number = ? WHERE id = ?", [warrantyNumber, inserted.insertId], db);
        await execute("UPDATE warranty_request_items SET warranty_id = ?, warranty_number = ? WHERE id = ?", [inserted.insertId, warrantyNumber, item.id], db);
        item.warranty_number = warrantyNumber;
        item.valid_until = end;
      }
      await execute(
        "UPDATE warranty_requests SET status = 'approved', admin_remark = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?",
        [remark?.trim() || null, adminId, id],
        db,
      );
      return toMailData({ ...req, admin_remark: remark ?? null }, items);
    });
    void warrantyRequestMail.approved(result);
    return this.get(id);
  },

  async reject(id: number, adminId: number, remark: string) {
    await migrateWarrantyRequestTables();
    const reason = remark.trim();
    if (reason.length < 3) throw new BusinessRuleError("Please give the reason, so the customer knows what to correct.");
    const mail = await withTransaction(async (db) => {
      const req = await queryOne<Row>("SELECT * FROM warranty_requests WHERE id = ? FOR UPDATE", [id], db);
      if (!req) throw new NotFoundError("Warranty registration");
      if (req.status !== "pending") throw new BusinessRuleError(`This registration is already ${req.status}.`);
      await execute(
        "UPDATE warranty_requests SET status = 'rejected', admin_remark = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?",
        [reason.slice(0, 500), adminId, id],
        db,
      );
      // Frees the serial numbers so the customer can register them again with corrected details.
      await execute("UPDATE warranty_request_items SET serial_key = NULL WHERE request_id = ?", [id], db);
      const items = await query<Row>("SELECT * FROM warranty_request_items WHERE request_id = ? ORDER BY id", [id], db);
      return toMailData({ ...req, admin_remark: reason }, items);
    });
    void warrantyRequestMail.rejected(mail);
    return this.get(id);
  },

  // ---------------------------------------------------------------- videos behind the warranty-card QR codes

  async qrVideos() {
    await migrateWarrantyRequestTables();
    const rows = await query<Row>("SELECT setting_key, setting_value FROM app_settings WHERE setting_key LIKE 'qr\\_video\\_%'");
    const map = new Map(rows.map((r) => [r.setting_key as string, (r.setting_value as string) || ""]));
    return QR_VIDEOS.map((v) => ({ code: v.code, label: v.label, path: `/qr/${v.code}`, url: map.get(`qr_video_${v.code}`) || null }));
  },

  async qrVideo(code: string) {
    const video = (await this.qrVideos()).find((v) => v.code === code);
    if (!video) throw new NotFoundError("Video");
    return video;
  },

  /** An https link (YouTube, Vimeo, Google Drive or a video file); empty clears it. */
  async updateQrVideo(code: string, url: string) {
    await migrateWarrantyRequestTables();
    if (!QR_VIDEOS.some((v) => v.code === code)) throw new NotFoundError("Video");
    const target = url.trim();
    if (target && !/^https:\/\/[^\s<>"']+$/i.test(target)) throw new BusinessRuleError("Paste the full video link, starting with https://");
    if (target.length > 255) throw new BusinessRuleError("The link is too long (255 characters at most).");
    await execute(
      "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
      [`qr_video_${code}`, target],
    );
    return this.qrVideos();
  },
};
