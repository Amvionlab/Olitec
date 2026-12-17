import { execute, query } from "./pool.js";
import { migrateMediaTables } from "./migrate-media.js";

/**
 * Olitec web support sheet (December 2026): product master, multi-serial warranty registration
 * reviewed by the admin, and the QR links printed on the warranty card.
 *
 * Runs once per process, like migrateMediaTables: adds columns and tables if missing and seeds the
 * product list once (flag in app_settings), so admin edits are never overwritten.
 */

type Seed = { type: string; phase: string; model: string; name: string; capacity: string };

/**
 * "Product List" sheet. Corrections to the sheet: model names typed with Greek capitals (Α, Ι, Ο)
 * are stored with Latin AIO; OLI-1H3L / OLI-1H3.6L descriptions were swapped; OLI-3H5H-AIO and
 * OLI-3H8H-AIO read 3 kW and 5 kW; OLI-L16-100 had no description.
 */
export const PRODUCT_LIST: Seed[] = [
  { type: "LV Inverter", phase: "Single", model: "OLI-1H3L", name: "Single Phase Hybrid 3 kW Low Voltage Inverter", capacity: "3 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H3.6L", name: "Single Phase Hybrid 3.6 kW Low Voltage Inverter", capacity: "3.6 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H4L", name: "Single Phase Hybrid 4 kW Low Voltage Inverter", capacity: "4 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H4.6L", name: "Single Phase Hybrid 4.6 kW Low Voltage Inverter", capacity: "4.6 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H5L", name: "Single Phase Hybrid 5 kW Low Voltage Inverter", capacity: "5 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H6L", name: "Single Phase Hybrid 6 kW Low Voltage Inverter", capacity: "6 kW" },
  { type: "LV Inverter", phase: "Single", model: "OLI-1H5L-2", name: "Single Phase Hybrid 5 kW Low Voltage Inverter", capacity: "5 kW" },
  { type: "HV Inverter", phase: "Three", model: "OLI-3H15H", name: "Three Phase Hybrid 15 kW High Voltage Inverter", capacity: "15 kW" },
  { type: "HV Inverter", phase: "Three", model: "OLI-3H20H", name: "Three Phase Hybrid 20 kW High Voltage Inverter", capacity: "20 kW" },
  { type: "HV Inverter", phase: "Three", model: "OLI-3H25H", name: "Three Phase Hybrid 25 kW High Voltage Inverter", capacity: "25 kW" },
  { type: "HV Inverter", phase: "Three", model: "OLI-3H29.9H", name: "Three Phase Hybrid 29.9 kW High Voltage Inverter", capacity: "29.9 kW" },
  { type: "HV Inverter", phase: "Three", model: "OLI-3H30H", name: "Three Phase Hybrid 30 kW High Voltage Inverter", capacity: "30 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H3H-AIO", name: "Single Phase Hybrid 3 kW High Voltage - All in One", capacity: "3 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H3.6H-AIO", name: "Single Phase Hybrid 3.6 kW High Voltage - All in One", capacity: "3.6 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H3.8H-AIO", name: "Single Phase Hybrid 3.8 kW High Voltage - All in One", capacity: "3.8 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H4H-AIO", name: "Single Phase Hybrid 4 kW High Voltage - All in One", capacity: "4 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H4.6H-AIO", name: "Single Phase Hybrid 4.6 kW High Voltage - All in One", capacity: "4.6 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H5H-AIO", name: "Single Phase Hybrid 5 kW High Voltage - All in One", capacity: "5 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H6H-AIO", name: "Single Phase Hybrid 6 kW High Voltage - All in One", capacity: "6 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H8H-AIO", name: "Single Phase Hybrid 8 kW High Voltage - All in One", capacity: "8 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H10H-AIO", name: "Single Phase Hybrid 10 kW High Voltage - All in One", capacity: "10 kW" },
  { type: "AIO", phase: "Single", model: "OLI-1H12H-AIO", name: "Single Phase Hybrid 12 kW High Voltage - All in One", capacity: "12 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H5H-AIO", name: "Three Phase Hybrid 5 kW High Voltage - All in One", capacity: "5 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H6H-AIO", name: "Three Phase Hybrid 6 kW High Voltage - All in One", capacity: "6 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H8H-AIO", name: "Three Phase Hybrid 8 kW High Voltage - All in One", capacity: "8 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H10H-AIO", name: "Three Phase Hybrid 10 kW High Voltage - All in One", capacity: "10 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H12H-AIO", name: "Three Phase Hybrid 12 kW High Voltage - All in One", capacity: "12 kW" },
  { type: "AIO", phase: "Three", model: "OLI-3H15H-AIO", name: "Three Phase Hybrid 15 kW High Voltage - All in One", capacity: "15 kW" },
  { type: "Battery", phase: "LV", model: "OLI-L16-100", name: "51.2 V 100 Ah LFP Battery Low Voltage", capacity: "5.12 kWh" },
  { type: "Battery", phase: "HV", model: "OLI-H16-100", name: "51.2 V 100 Ah LFP Battery High Voltage", capacity: "5.12 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B7H-AIO", name: "All in One 7 kWh Battery", capacity: "7 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B14H-AIO", name: "All in One 14 kWh Battery", capacity: "14 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B21H-AIO", name: "All in One 21 kWh Battery", capacity: "21 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B28H-AIO", name: "All in One 28 kWh Battery", capacity: "28 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B35H-AIO", name: "All in One 35 kWh Battery", capacity: "35 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B42H-AIO", name: "All in One 42 kWh Battery", capacity: "42 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B49H-AIO", name: "All in One 49 kWh Battery", capacity: "49 kWh" },
  { type: "Battery", phase: "AIO", model: "OLI-B56H-AIO", name: "All in One 56 kWh Battery", capacity: "56 kWh" },
];

/**
 * QR codes printed on the warranty card open olitec.in/qr/warranty (the registration form),
 * /qr/video-demo1 and /qr/feedback1. The two video pages play the video set here by the admin.
 */
export const QR_VIDEOS = [
  { code: "video-demo1", label: "Demo registration process video" },
  { code: "feedback1", label: "Customer feedback demo video" },
] as const;

/** Product types and phases from Olitec's product list; Product Master offers exactly these. */
export const PRODUCT_TYPES = ["LV Inverter", "HV Inverter", "AIO", "Battery"] as const;
export const PRODUCT_PHASES: Record<string, readonly string[]> = {
  "LV Inverter": ["Single", "Three"],
  "HV Inverter": ["Single", "Three"],
  AIO: ["Single", "Three"],
  Battery: ["LV", "HV", "AIO"],
};

async function hasColumn(table: string, column: string) {
  return (await query(`SHOW COLUMNS FROM ${table} LIKE ?`, [column])).length > 0;
}

let ensured = false;
let running: Promise<void> | null = null;

export async function migrateWarrantyRequestTables(): Promise<void> {
  if (ensured) return;
  if (running) return running;
  running = (async () => {
    try {
      await migrateMediaTables(); // app_settings

      // Product master: phase, and whether the model has a public page under /products.
      // Older databases (backend/database/warranty_db_fresh.sql before December 2026) have no capacity column.
      if (!(await hasColumn("products", "capacity"))) {
        await execute("ALTER TABLE products ADD COLUMN capacity VARCHAR(50) NULL AFTER category");
      }
      // The warranty period comes from Olitec per model; until it is entered it stays empty (NULL).
      const warrantyColumn = await query<{ Null: string }>("SHOW COLUMNS FROM products LIKE 'warranty_months'");
      if (warrantyColumn[0]?.Null === "NO") {
        await execute("ALTER TABLE products MODIFY warranty_months SMALLINT UNSIGNED NULL DEFAULT NULL");
      }
      if (!(await hasColumn("products", "phase"))) {
        await execute("ALTER TABLE products ADD COLUMN phase VARCHAR(20) NULL AFTER category");
      }
      if (!(await hasColumn("products", "show_on_website"))) {
        await execute("ALTER TABLE products ADD COLUMN show_on_website TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active");
      }

      await execute(`
        CREATE TABLE IF NOT EXISTS warranty_requests (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          request_number VARCHAR(20) NOT NULL,
          customer_name VARCHAR(100) NOT NULL,
          mobile CHAR(10) NOT NULL,
          email VARCHAR(191) NOT NULL,
          state VARCHAR(80) NOT NULL,
          pincode CHAR(6) NOT NULL,
          city VARCHAR(100) NOT NULL,
          address VARCHAR(500) NOT NULL,
          installation_date DATE NOT NULL,
          installer_name VARCHAR(150) NOT NULL,
          installer_contact VARCHAR(15) NOT NULL,
          installer_state VARCHAR(80) NOT NULL,
          installer_pincode CHAR(6) NOT NULL,
          installer_city VARCHAR(100) NOT NULL,
          installer_address VARCHAR(500) NOT NULL,
          status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
          admin_remark VARCHAR(500) NULL,
          reviewed_by INT UNSIGNED NULL,
          reviewed_at DATETIME NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_warranty_requests_number (request_number),
          KEY idx_warranty_requests_status_created (status, created_at),
          KEY idx_warranty_requests_mobile (mobile)
        ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
      `);

      // One row per unit. serial_key is set while the unit is pending or approved, so the same serial
      // cannot be in two live registrations; a rejected request frees it (NULL) for a new attempt.
      await execute(`
        CREATE TABLE IF NOT EXISTS warranty_request_items (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          request_id INT UNSIGNED NOT NULL,
          serial_number VARCHAR(150) NOT NULL,
          serial_key VARCHAR(150) NULL,
          product_id INT UNSIGNED NULL,
          product_type VARCHAR(100) NULL,
          product_model VARCHAR(100) NOT NULL,
          product_name VARCHAR(150) NULL,
          warranty_id INT UNSIGNED NULL,
          warranty_number VARCHAR(50) NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_warranty_request_items_serial (serial_key),
          KEY idx_warranty_request_items_request (request_id),
          CONSTRAINT fk_warranty_request_items_request FOREIGN KEY (request_id) REFERENCES warranty_requests (id) ON DELETE CASCADE
        ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
      `);

      await execute(`
        CREATE TABLE IF NOT EXISTS warranty_request_files (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          request_id INT UNSIGNED NOT NULL,
          item_id INT UNSIGNED NULL COMMENT 'Set for a serial-number label photo',
          kind ENUM('installation', 'serial') NOT NULL,
          storage_key VARCHAR(255) NOT NULL,
          original_file_name VARCHAR(255) NOT NULL,
          mime_type VARCHAR(100) NOT NULL,
          size_bytes INT UNSIGNED NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_warranty_request_files_key (storage_key),
          KEY idx_warranty_request_files_request (request_id),
          CONSTRAINT fk_warranty_request_files_request FOREIGN KEY (request_id) REFERENCES warranty_requests (id) ON DELETE CASCADE
        ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci
      `);

      for (const video of QR_VIDEOS) {
        await execute("INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES (?, '')", [`qr_video_${video.code}`]);
      }
      // Redirect targets from the first version of this feature (never deployed).
      await execute("DELETE FROM app_settings WHERE setting_key IN ('qr_warranty', 'qr_video-demo1', 'qr_feedback1')");

      const seeded = await execute(
        "INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES ('product_list_2026_12_seeded', '1')",
      );
      if (seeded.affectedRows === 1) {
        for (const p of PRODUCT_LIST) {
          const slug = p.model.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          // Existing rows keep their slug (older product pages link to it). A model already shown on the
          // website stays shown; one that was switched off becomes usable for registration but stays hidden.
          await execute(
            `INSERT INTO products (slug, name, model_number, category, phase, capacity, short_description, warranty_months, price_inr, is_active, show_on_website)
             VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 1, 0)
             ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category), phase = VALUES(phase),
               capacity = VALUES(capacity), short_description = VALUES(short_description),
               show_on_website = IF(is_active = 1, show_on_website, 0), is_active = 1`,
            [slug, p.name, p.model, p.type, p.phase, p.capacity, p.name],
          );
        }
        console.log(`[DB] Product list seeded (${PRODUCT_LIST.length} models).`);
      }

      // The first version of the seed guessed 60 / 120 months; Olitec's list gives no warranty period.
      const unset = await execute(
        "INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES ('product_warranty_unset_2026_12', '1')",
      );
      if (unset.affectedRows === 1) {
        await execute(
          `UPDATE products SET warranty_months = NULL WHERE model_number IN (${PRODUCT_LIST.map(() => "?").join(", ")})`,
          PRODUCT_LIST.map((p) => p.model),
        );
      }

      ensured = true;
    } finally {
      running = null;
    }
  })();
  return running;
}
