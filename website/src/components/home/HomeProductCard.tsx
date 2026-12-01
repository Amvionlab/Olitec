"use client";

import { useState } from "react";
import Link from "next/link";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { LazyProduct3DViewer } from "@/components/products/LazyProduct3DViewer";
import { cn } from "@/lib/cn";

interface HomeProductCardProps {
  item: {
    icon: string;
    tone: string;
    eyebrow: string;
    title: string;
    tagline: string;
    models: readonly string[];
    href: string;
  };
  index: number;
}

export function HomeProductCard({ item, index }: HomeProductCardProps) {
  const [batteryVariant, setBatteryVariant] = useState<"wall" | "stack">("wall");
  const isGreen = item.tone === "green";
  const category = isGreen ? "Battery" : "Hybrid Inverter";
  const headingColor = isGreen ? "#1F7A34" : "#C46E0E";
  const boxGradient = isGreen
    ? "bg-gradient-to-b from-[#E7F1E5] to-[#D6E9D4]"
    : "bg-gradient-to-b from-[#ECA23F] to-[#F3BE48]";

  // Normalized eyebrow heading per review M5 with Gopi
  const headingText = isGreen
    ? "LFP BATTERY"
    : item.eyebrow.toUpperCase();

  return (
    <li className="flex w-full max-w-[382px]">
      <ScrollReveal delay={index * 140} className="flex w-full">
        <div className="group flex h-full w-full flex-col overflow-hidden rounded-[28px] border border-[#e6e2d8] bg-white p-6 shadow-xs transition-all duration-300 ease-out hover:-translate-y-2 hover:border-[#E8962C] hover:shadow-xl hover:shadow-[#E8962C]/10">
          {/* Eyebrow Heading above product box */}
          <p
            className="mb-3.5 text-center text-xs sm:text-[13px] font-bold uppercase tracking-[0.14em]"
            style={{ color: headingColor }}
          >
            {headingText}
          </p>

          {/* Authentic 3D Render from original CAD model inside the coloured box */}
          <div
            className={`relative h-60 sm:h-64 w-full rounded-[22px] ${boxGradient} overflow-hidden shadow-inner flex items-center justify-center`}
          >
            <LazyProduct3DViewer
              category={category}
              name={item.title}
              modelNumber={item.models[0]}
              batteryVariant={isGreen ? batteryVariant : undefined}
              height="100%"
              className="size-full bg-transparent"
              autoRotateInit={false}
              showHotspots={false}
              simpleGifMode={true}
            />

            {isGreen && (
              <div className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-0.5 rounded-full bg-white/90 p-0.5 shadow-xs ring-1 ring-black/10 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setBatteryVariant("wall")}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[10px] font-bold transition cursor-pointer",
                    batteryVariant === "wall" ? "bg-[#1F7A34] text-white" : "text-[#161E2C] hover:bg-black/5",
                  )}
                >
                  Wall
                </button>
                <button
                  type="button"
                  onClick={() => setBatteryVariant("stack")}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[10px] font-bold transition cursor-pointer",
                    batteryVariant === "stack" ? "bg-[#1F7A34] text-white" : "text-[#161E2C] hover:bg-black/5",
                  )}
                >
                  Stack
                </button>
              </div>
            )}
          </div>

          {/* Title & Tagline */}
          <h3 className="mt-6 text-center text-[21px] sm:text-[22px] font-extrabold leading-[1.3] text-[#161E2C] transition-colors duration-300 group-hover:text-[#D45C0A]">
            {item.title}
          </h3>
          <p className="mx-auto mt-2 max-w-[280px] flex-1 text-center text-[14px] font-medium leading-[22px] text-slate-600">
            {item.tagline}
          </p>

          {/* "Know More" orange gradient button (M5 style) */}
          <div className="mb-1 mt-7 flex justify-center">
<Link
  href={item.href}
                className="inline-flex h-[48px] items-center justify-center gap-3.5 rounded-full bg-gradient-to-r from-[#E8962C] to-[#F3BE48] px-7 text-sm sm:text-[15px] font-extrabold text-[#161E2C] shadow-[0_8px_20px_rgb(232_150_44/0.28)] transition hover:brightness-105 active:scale-95"
              aria-label={`Know more about the ${item.title}`}
            >
              <span>Know More</span>
              <span className="flex size-7 items-center justify-center rounded-full bg-white text-[#161E2C] shadow-xs">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </span>
            </Link>
          </div>
        </div>
      </ScrollReveal>
    </li>
  );
}
