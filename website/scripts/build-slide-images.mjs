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
 *   1-olitec-banner-image-corrected / hero-banner                      Home banner
 *
 * Every image is written as WebP at 720, 1280, 1920 and 2560 px wide (never wider than its
 * source), each kept to about 300–500 KB, and the widths made are recorded in
 * src/content/slide-images.json so the page offers exactly those sizes in its srcset.
 */
import { readdir, writeFile, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const slidesOut = path.join(root, "public/images/business-lines");
const heroOut = path.join(root, "public/images/legacy");
const manifestPath = path.join(root, "src/content/slide-images.json");

const SLIDE_WIDTHS = [720, 1280, 1920, 2560];
const MAX_BYTES = 500 * 1024;

const aliases = {
  "19a": "ground-mount-1",
  "19b": "ground-mount-2",
  "19c": "ground-mount-3",
  "20a": "turnkey-1",
  "20b": "turnkey-2",
  "20c": "turnkey-3",
  "1-olitec-banner-image-corrected": "hero-banner",
};
const slideNames = new Set([
  "ground-mount-1", "ground-mount-2", "ground-mount-3",
  "turnkey-1", "turnkey-2", "turnkey-3",
  "storage-1", "storage-2", "storage-3",
]);

/** File name for one width: the 1280 px file keeps the plain name the site has always used. */
function slideFile(name, width) {
  return width === 1280 ? `${name}.webp` : `${name}-${width}.webp`;
}

/**
 * Highest WebP quality from the list that stays under the size cap. Drone photos with heavy
 * sensor grain (fine gravel, long panel rows) stay above the cap even at low quality, and low
 * quality makes them blocky; for those, a very light softening (0.7 px) removes the grain the
 * encoder was spending its bytes on, and the image is encoded again from quality 80 down.
 */
async function encode(input, width, height, qualities = [85, 82, 78, 74, 70]) {
  let pipeline = sharp(input).rotate();
  pipeline = height
    ? pipeline.resize(width, height, { fit: "cover", position: "centre" })
    : pipeline.resize({ width, withoutEnlargement: true });
  const resized = await pipeline.toBuffer();
  const tryQualities = async (source, list) => {
    let out;
    for (const quality of list) {
      out = await sharp(source).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
      if (out.length <= MAX_BYTES) break;
    }
    return out;
  };
  const out = await tryQualities(resized, qualities);
  if (out.length <= MAX_BYTES) return out;
  const softened = await sharp(resized).blur(0.7).toBuffer();
  return tryQualities(softened, [80, 77, 74, 70, 66, 62]);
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
      for (const width of [1600, 2576]) {
        // Flat illustration: a high quality keeps the lines and text crisp and is still small.
        const buf = await encode(input, Math.min(width, srcWidth), undefined, [94, 90, 85]);
        await writeFile(path.join(heroOut, `hero-banner-${width}.webp`), buf);
        console.log(`hero-banner-${width}.webp  ${Math.round(buf.length / 1024)} KB`);
      }
      continue;
    }
    if (!slideNames.has(name)) {
      console.warn(`Skipped ${file}: not a slide or banner name this script knows.`);
      continue;
    }

    // Slides are shown 16:9; anything else is centre-cropped to 16:9.
    const widths = SLIDE_WIDTHS.filter((w) => w <= srcWidth);
    if (srcWidth > 0 && !widths.includes(srcWidth) && srcWidth < 2560) widths.push(srcWidth);
    widths.sort((a, b) => a - b);
    const ratioOff = Math.abs(srcWidth / srcHeight - 16 / 9) > 0.01;
    for (const width of widths) {
      const buf = await encode(input, width, ratioOff ? Math.round((width * 9) / 16) : undefined);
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
