/**
 * Builds the "What Olitec does" slide images and the home banner from the full-size files
 * Olitec shares (Items M2 and M14: slides 3840 × 2160, banner 2576 × 1030).
 *
 *   node scripts/build-slide-images.mjs <folder with the full-size files>
 *
 * The folder may hold any of these (jpg, jpeg, png or webp), named as Olitec numbers them
 * or as the site does:
 *   19a / ground-mount-1, 19b / ground-mount-2, 19c / ground-mount-3   Ground-mount EPC
 *   20a / turnkey-1,      20b / turnkey-2,      20c / turnkey-3        Turnkey solutions
 *   storage-1, storage-2, storage-3                                    Inverters and storage (after approval)
 *   2-olitec-banner-image-with-tint / hero-banner                      Home banner (desktop)
 *
 * Slides (3 December review): WebP at 2560 px for large and Retina screens and 1080 px for
 * phones, resized straight from Olitec's file with no other change (no crop, colour or
 * sharpening), at the highest quality that stays near 500 KB. The widths made are recorded in
 * src/content/slide-images.json.
 * Banner: Olitec's file is copied byte for byte (2576 x 1030), never re-encoded.
 */
import { readdir, writeFile, readFile, stat, copyFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const slidesOut = path.join(root, "public/images/business-lines");
const heroOut = path.join(root, "public/images/legacy");
const manifestPath = path.join(root, "src/content/slide-images.json");

const SLIDE_WIDTHS = [1080, 2560];
const MAX_BYTES = 500 * 1024;

const aliases = {
  "19a": "ground-mount-1",
  "19b": "ground-mount-2",
  "19c": "ground-mount-3",
  "20a": "turnkey-1",
  "20b": "turnkey-2",
  "20c": "turnkey-3",
  "2-olitec-banner-image-with-tint": "hero-banner",
};
const slideNames = new Set([
  "ground-mount-1", "ground-mount-2", "ground-mount-3",
  "turnkey-1", "turnkey-2", "turnkey-3",
  "storage-1", "storage-2", "storage-3",
]);

function slideFile(name, width) {
  return `${name}-${width}.webp`;
}

/**
 * Highest WebP quality from the list that stays under the size cap; if none does, the lowest
 * quality in the list is kept. The picture itself is never altered (no blur or sharpening).
 */
async function encode(input, width, qualities = [86, 84, 82, 80, 78, 76, 74, 72]) {
  const resized = await sharp(input).rotate().resize({ width, withoutEnlargement: true }).toBuffer();
  let out;
  for (const quality of qualities) {
    out = await sharp(resized).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
    if (out.length <= MAX_BYTES) break;
  }
  return out;
}

async function main() {
  const dir = process.argv[2];
  if (!dir) {
    console.error("Usage: node scripts/build-slide-images.mjs <folder with the full-size files>");
    process.exit(1);
  }
  const manifest = JSON.parse(await readFile(manifestPath, "utf8").catch(() => "{}"));
  const files = (await readdir(dir)).filter((f) => /\.(jpe?g|png|webp)$/i.test(f));
  if (!files.length) console.warn("No jpg, png or webp files found in", dir);

  for (const file of files) {
    const base = path.parse(file).name.toLowerCase().replace(/\s+/g, "-");
    const key = Object.keys(aliases).find((a) => base === a || base.startsWith(`${a}-`) || base.startsWith(`${a}_`));
    const name = key ? aliases[key] : base;
    const input = path.join(dir, file);
    const { width: srcWidth = 0, height: srcHeight = 0 } = await sharp(input).metadata();

    if (name === "hero-banner") {
      const ext = path.extname(file).toLowerCase().replace(".jpeg", ".jpg");
      await copyFile(input, path.join(heroOut, `hero-banner-${srcWidth}${ext}`));
      console.log(`hero-banner-${srcWidth}${ext}  copied unchanged`);
      continue;
    }
    if (!slideNames.has(name)) {
      console.warn(`Skipped ${file}: not a slide or banner name this script knows.`);
      continue;
    }

    const widths = SLIDE_WIDTHS.filter((w) => w <= srcWidth);
    if (srcWidth > 0 && srcWidth < 2560 && !widths.includes(srcWidth)) widths.push(srcWidth);
    widths.sort((a, b) => a - b);
    if (Math.abs(srcWidth / srcHeight - 16 / 9) > 0.01) console.warn(`${file} is not 16:9; it is used as supplied.`);
    for (const width of widths) {
      const buf = await encode(input, width);
      await writeFile(path.join(slidesOut, slideFile(name, width)), buf);
      console.log(`${slideFile(name, width)}  ${Math.round(buf.length / 1024)} KB`);
    }
    manifest[name] = widths;
  }

  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log("Updated", path.relative(root, manifestPath));
  await stat(manifestPath);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
