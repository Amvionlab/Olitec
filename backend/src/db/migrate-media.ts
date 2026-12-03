import { execute, query, queryOne } from "./pool.js";

/** Initial editorial entries seeded once on first setup (chronological oldest -> newest so newest appears first). */
export const INITIAL_MEDIA_SEED = [
  {
    type: "video",
    title: "Hybrid Inverter vs Traditional UPS: Understanding The Difference",
    source: "YouTube",
    publishedLabel: "July 2026",
    url: "https://www.youtube.com",
    excerpt:
      "A 5-minute technical guide explaining sub-10ms switchover, solar priority routing, and lithium battery management.",
    badge: "Explainer Video",
  },
  {
    type: "social",
    title: "From Butterfly Appliances Heritage to Modern Clean Tech Manufacturing",
    source: "Instagram",
    publishedLabel: "August 2026",
    url: "https://www.instagram.com",
    excerpt:
      "Four decades of precision manufacturing excellence now channelled into creating India's most dependable solar and energy storage hardware.",
    badge: "Company Story",
  },
  {
    type: "article",
    title: "Empowering Distributed Solar: How Olitec is Solving Peak Load Challenges",
    source: "Renewable Tech Review",
    publishedLabel: "September 2026",
    url: "https://www.linkedin.com/company/olitec",
    excerpt:
      "With built-in peak shaving and smart time-of-use scheduling, Olitec inverters reduce grid strain while ensuring uninterrupted hospital and factory uptime.",
    badge: "Press Release",
  },
  {
    type: "social",
    title: "Why Indian Commercial Installations Require Unbalanced Three-Phase Inverters",
    source: "LinkedIn Post",
    publishedLabel: "October 2026",
    url: "https://www.linkedin.com/company/olitec",
    excerpt:
      "Real-world commercial sites rarely have equal loads across R, Y, and B phases. Our OLI-3H series supports up to 100% phase imbalance safely.",
    badge: "Technical Note",
  },
  {
    type: "video",
    title: "Inside Olitec's R&D Facility: Powering 24/7 Clean Energy with LFP Batteries",
    source: "YouTube",
    publishedLabel: "October 2026",
    url: "https://www.youtube.com",
    excerpt:
      "Take an exclusive walkthrough of our state-of-the-art power electronics testing and passive convection thermal validation labs.",
    badge: "Video Tour",
  },
  {
    type: "article",
    title: "Olitec Unveils Next-Gen Hybrid Inverters & LFP Storage Systems in Tamil Nadu",
    source: "Clean Energy India",
    publishedLabel: "November 2026",
    url: "https://www.linkedin.com/company/olitec",
    excerpt:
      "Olitec's new manufacturing facility in Katpadi, Vellore begins delivery of indigenous single-phase and three-phase hybrid inverters engineered for Indian grid resilience.",
    badge: "Industry Feature",
  },
] as const;

let tablesEnsured = false;
let ensurePromise: Promise<void> | null = null;

/**
 * Ensures `media_items` and `app_settings` tables exist and seeds initial media items
 * once only (`media_initial_seeded` flag prevents deleted items from returning).
 */
export async function migrateMediaTables(): Promise<void> {
  if (tablesEnsured) return;
  if (ensurePromise) return ensurePromise;

  ensurePromise = (async () => {
    try {
      await execute(`
        CREATE TABLE IF NOT EXISTS media_items (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          type ENUM('article', 'video', 'social') NOT NULL DEFAULT 'article',
          title VARCHAR(255) NOT NULL,
          source VARCHAR(120) NOT NULL,
          published_label VARCHAR(80) NOT NULL,
          url VARCHAR(1000) NOT NULL,
          excerpt TEXT NOT NULL,
          badge VARCHAR(80) NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_media_type_created (type, created_at)
        ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
      `);

      // Picture for the link card (1 December review item 7): storage key under uploads/media/.
      const pictureCol = await query<Record<string, unknown>>("SHOW COLUMNS FROM media_items LIKE 'picture_key'");
      if (pictureCol.length === 0) {
        await execute("ALTER TABLE media_items ADD COLUMN picture_key VARCHAR(255) NULL AFTER badge");
      }

      await execute(`
        CREATE TABLE IF NOT EXISTS app_settings (
          setting_key VARCHAR(64) NOT NULL,
          setting_value VARCHAR(255) NOT NULL,
          updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (setting_key)
        ) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
      `);

      // Only seed once ever: INSERT IGNORE returns affectedRows === 1 on first initialization.
      const flagResult = await execute(
        "INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES ('media_initial_seeded', '1')",
      );

      if (flagResult.affectedRows === 1) {
        const countRow = await queryOne<{ cnt: number }>("SELECT COUNT(*) AS cnt FROM media_items");
        if (!countRow || Number(countRow.cnt) === 0) {
          for (const item of INITIAL_MEDIA_SEED) {
            await execute(
              `INSERT INTO media_items (type, title, source, published_label, url, excerpt, badge)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [item.type, item.title, item.source, item.publishedLabel, item.url, item.excerpt, item.badge],
            );
          }
          console.log("[DB] Seeded initial media_items entries (one-time).");
        }
      }

      tablesEnsured = true;
      console.log("[DB] media_items table ensured.");
    } catch (err) {
      console.error("[DB] Migration error in migrateMediaTables:", err);
      throw err;
    } finally {
      ensurePromise = null;
    }
  })();

  return ensurePromise;
}
