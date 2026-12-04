"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import slideImageWidths from "@/content/slide-images.json";

interface CrossfadeImageSlideshowProps {
  images: string[];
  alt: string;
  className?: string;
  /** Pause cycling (e.g. while the slide is not the visible one). */
  paused?: boolean;
}

/** Item M14: about 5 seconds per image, 1.2 second crossfade, looping. */
const INTERVAL = 5000;
/** With "Reduce motion" on the crossfade keeps running (it is not movement), just slower. */
const REDUCED_INTERVAL = 7000;
const FADE_DURATION = 1200;

const widthsByName = slideImageWidths as Record<string, number[]>;

/**
 * Files for one slide, made by scripts/build-slide-images.mjs from Olitec's full-size image
 * (3 December review): the full 2560 px file for tablets, laptops and large or Retina screens,
 * and the 1080 px file for phones. Each is a single file per screen size (no srcset width
 * descriptors), so the browser loads and reports the file at its real size.
 */
function slideFiles(src: string) {
  const base = src.replace(/\.webp$/, "");
  const widths = widthsByName[base.split("/").pop()!] ?? [1080, 2560];
  const large = Math.max(...widths);
  const phone = widths.includes(1080) ? 1080 : Math.min(...widths);
  return { large: `${base}-${large}.webp`, phone: `${base}-${phone}.webp`, width: large, height: Math.round((large * 9) / 16) };
}

/**
 * Crossfade without a washed-out look: every image stays mounted (so the next one is already
 * decoded), the incoming image fades in ON TOP of the current one, and the current image stays
 * fully visible underneath until the fade has finished. Under "Reduce motion" the images still
 * crossfade (Item 10 of the 1 December review), at about 7 seconds each.
 */
export function CrossfadeImageSlideshow({ images, alt, className, paused = false }: CrossfadeImageSlideshowProps) {
  const [active, setActive] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  // Every image is in the page from the start (the 2nd and 3rd load lazily, at low priority),
  // so the crossfade works the same on phones, tablets and desktops.
  const [primed, setPrimed] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setPrimed(true), 1000);
    return () => clearTimeout(t);
  }, [paused]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (paused || !primed || images.length <= 1) return;
    const timer = setTimeout(() => {
      setPrevious(active);
      setActive((active + 1) % images.length);
    }, reducedMotion ? REDUCED_INTERVAL : INTERVAL);
    return () => clearTimeout(timer);
  }, [active, images.length, reducedMotion, paused, primed]);

  // Once the fade is complete the old image can drop to the back of the stack.
  useEffect(() => {
    if (previous === null) return;
    const timer = setTimeout(() => setPrevious(null), FADE_DURATION + 50);
    return () => clearTimeout(timer);
  }, [previous]);

  const showImage = (index: number) => {
    if (index === active) return;
    setPrevious(active);
    setActive(index);
  };

  if (!images.length) return null;
  const shown = active;

  return (
    <div
      className={cn("relative isolate h-full w-full overflow-hidden", className)}
      role="region"
      aria-label="Project images"
      aria-roledescription="carousel"
    >
      {images.map((src, index) => {
        const isActive = index === shown;
        const isPrevious = index === previous && !isActive;
        const files = slideFiles(src);
        return (
          <picture key={src}>
            <source media="(min-width: 768px)" srcSet={files.large} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={files.phone}
              alt={isActive ? alt : ""}
              aria-hidden={isActive ? undefined : true}
              width={files.width}
              height={files.height}
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "auto" : "low"}
              decoding="async"
              className="absolute inset-0 size-full object-cover object-center"
              style={{
                opacity: isActive || isPrevious ? 1 : 0,
                zIndex: isActive ? 2 : isPrevious ? 1 : 0,
                transition: isActive ? `opacity ${FADE_DURATION}ms ease-in-out` : "none",
              }}
            />
          </picture>
        );
      })}

      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 md:left-auto md:right-6 md:translate-x-0">
          {images.map((_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Show image ${index + 1} of ${images.length}`}
              aria-current={active === index ? "true" : undefined}
              onClick={() => showImage(index)}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                active === index ? "w-5 bg-white" : "w-2 bg-white/45 hover:bg-white/70",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
