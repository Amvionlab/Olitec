import { HomeContainer } from "@/components/home/primitives";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

/**
 * Item M4: "Each line of business strengthens the others" band.
 * Soft, wide sun-like radial gradient from just outside the left edge (no ring, no hot spot);
 * on the right, Olitec's original three-circle picture as shared (Inverters and storage on top),
 * directly on the background with no box, each circle labelled beneath.
 */

/** Olitec's original picture (assets/images/synergy.jpg), cropped to the circles. Centres in % of the crop. */
const nodes = [
  { key: "solar", label: "Solar plants", x: 12.1, y: 59.3 },
  { key: "storage", label: "Inverters and storage", x: 50.1, y: 31.4 },
  { key: "turnkey", label: "Turnkey solutions", x: 88.1, y: 63 },
] as const;

export function SynergyBand({ statement, accent }: { statement: string; accent: string }) {
  const before = statement.endsWith(accent) ? statement.slice(0, -accent.length) : statement;

  return (
    <section
      className="relative overflow-hidden py-16 xl:py-20"
      style={{
        background:
          "radial-gradient(ellipse 140% 220% at -6% 50%, #FFDBA6 0%, #FFE4BC 33%, #FFEED4 66%, #FFF6E8 100%)",
      }}
      aria-label="How our lines of business connect"
    >
      <ScrollReveal>
        <HomeContainer className="max-w-[1200px] xl:max-w-[1260px] 2xl:max-w-[1260px]">
          <div className="flex flex-col items-center gap-10 lg:flex-row lg:justify-between lg:gap-14">
            <h2 className="max-w-[600px] text-[24px] font-bold leading-[1.45] text-[#161E2C] sm:text-[30px] xl:text-[34px]">
              {before}
              <span className="text-[#1F7A34]">{accent}</span>
            </h2>

            <figure className="relative w-full max-w-[640px] shrink-0 lg:w-[54%]">
              {/* Its cream background was made transparent, so the circles stand directly on the band. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/home/synergy-circles-1900.webp"
                srcSet="/images/home/synergy-circles-960.webp 960w, /images/home/synergy-circles-1900.webp 1900w"
                sizes="(min-width: 1024px) 640px, 100vw"
                width={1900}
                height={810}
                loading="lazy"
                decoding="async"
                alt="Three connected circles: Inverters and storage on top, Solar plants on the left and Turnkey solutions on the right"
                className="h-auto w-full"
              />
              <figcaption className="contents">
                {nodes.map(({ key, label, x, y }) => (
                  <span
                    key={key}
                    className="absolute -translate-x-1/2 whitespace-nowrap text-[11px] font-bold text-[#161E2C] [text-shadow:0_0_6px_#FFF6E8,0_0_3px_#FFF6E8] sm:text-[14px]"
                    style={{ left: `${x}%`, top: `${y + 13}%` }}
                  >
                    {label}
                  </span>
                ))}
              </figcaption>
            </figure>
          </div>
        </HomeContainer>
      </ScrollReveal>
    </section>
  );
}
