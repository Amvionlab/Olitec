import { HomeContainer } from "@/components/home/primitives";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

/**
 * Item M4: "Each line of business strengthens the others" band.
 * Soft, wide sun-like radial gradient from just outside the left edge (no ring, no hot spot);
 * on the right, the three circles from Olitec's picture 4 as shared: a triangle with Inverters and
 * storage on top, directly on the background with no box, each circle labelled.
 */

/** Circles cut from Olitec's picture 4 (business band, final look). Label centres in % of the picture. */
const labels = [
  { key: "storage", label: "Inverters and storage", x: 49.8, y: 6.9 },
  { key: "solar", label: "Solar plants", x: 20, y: 88.3 },
  { key: "turnkey", label: "Turnkey solutions", x: 79.8, y: 88.3 },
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
            <h2 className="max-w-[640px] text-[24px] font-medium leading-[1.45] text-[#161E2C] sm:text-[30px] xl:text-[34px]">
              {before}
              <span className="text-[#1F7A34]">{accent}</span>
            </h2>

            <figure className="relative w-full max-w-[460px] shrink-0 lg:w-[40%]">
              {/* The picture's background was made transparent, so the circles stand directly on the band. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/home/business-circles.webp"
                width={650}
                height={640}
                loading="lazy"
                decoding="async"
                alt="Three connected circles: Inverters and storage on top, Solar plants and Turnkey solutions below"
                className="h-auto w-full"
              />
              <figcaption className="contents">
                {labels.map(({ key, label, x, y }) => (
                  <span
                    key={key}
                    className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-[13px] font-semibold text-[#161E2C] sm:text-[16px]"
                    style={{ left: `${x}%`, top: `${y}%` }}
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
