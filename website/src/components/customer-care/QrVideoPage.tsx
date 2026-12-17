import Link from "next/link";
import { ArrowRight, PlayCircle, ShieldCheck } from "lucide-react";
import { LegacyPage } from "@/components/legacy/ui";
import { CustomerCareBanner } from "@/components/layout/CustomerCareBanner";

/**
 * Pages behind the video QR codes on the printed warranty card (olitec.in/qr/video-demo1 and
 * /qr/feedback1). The video link is set in Admin → QR Videos; until then the page says it is coming.
 */
const API = (process.env.API_INTERNAL_URL || "http://127.0.0.1:4000/api").replace(/\/$/, "");

async function videoUrl(code: string): Promise<string | null> {
  try {
    const res = await fetch(`${API}/qr/${code}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { url?: string | null } };
    const url = body.data?.url;
    return url && /^https:\/\//i.test(url) ? url : null;
  } catch {
    return null;
  }
}

type Player = { kind: "iframe"; src: string } | { kind: "file"; src: string } | { kind: "link"; src: string };

/** YouTube, Vimeo and Google Drive links play inside the page; a video file plays directly; anything else opens in a new tab. */
function playerFor(url: string): Player {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: "link", src: url };
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  let youtubeId: string | null = null;
  if (host === "youtu.be") youtubeId = u.pathname.slice(1).split("/")[0];
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    youtubeId = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1] ?? null;
  }
  if (youtubeId && /^[\w-]{6,20}$/.test(youtubeId)) {
    return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${youtubeId}?rel=0&modestbranding=1` };
  }
  const vimeoId = host === "vimeo.com" ? u.pathname.match(/^\/(\d+)/)?.[1] : host === "player.vimeo.com" ? u.pathname.match(/^\/video\/(\d+)/)?.[1] : undefined;
  if (vimeoId) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeoId}` };
  const driveId = host === "drive.google.com" ? (u.pathname.match(/\/file\/d\/([\w-]+)/)?.[1] ?? u.searchParams.get("id")) : null;
  if (driveId) return { kind: "iframe", src: `https://drive.google.com/file/d/${driveId}/preview` };
  if (/\.(mp4|webm|m4v|mov)$/i.test(u.pathname)) return { kind: "file", src: url };
  return { kind: "link", src: url };
}

export async function QrVideoPage({ code, title, lead }: { code: string; title: string; lead: string }) {
  const url = await videoUrl(code);
  const player = url ? playerFor(url) : null;

  return (
    <LegacyPage>
      <CustomerCareBanner />
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
        <div className="mb-8 max-w-3xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#A8450A]">
            <PlayCircle className="size-4" />
            <span>Olitec warranty card</span>
          </div>
          <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-[#161E2C] sm:text-4xl">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">{lead}</p>
        </div>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-sm">
          {player?.kind === "iframe" && (
            <iframe
              src={player.src}
              title={title}
              className="aspect-video w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          )}
          {player?.kind === "file" && <video src={player.src} controls playsInline preload="metadata" className="aspect-video w-full" />}
          {(!player || player.kind === "link") && (
            <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#161E2C] to-[#2a3446] px-6 text-center text-white">
              <PlayCircle className="size-14 text-amber-400" />
              {player ? (
                <a href={player.src} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-amber-500 px-7 text-sm font-bold text-black hover:bg-amber-400">
                  Watch the video <ArrowRight size={16} />
                </a>
              ) : (
                <p className="text-lg font-semibold">Video coming soon</p>
              )}
            </div>
          )}
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-3xl border border-amber-200 bg-gradient-to-b from-[#FFF9F2] to-white p-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#FFF1DF] text-[#D45C0A]">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Register your Olitec warranty</h2>
              <p className="text-xs text-slate-600">Within 60 days of installation. Keep your serial numbers and photos ready.</p>
            </div>
          </div>
          <Link href="/qr/warranty" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#161E2C] px-6 text-sm font-bold text-white hover:bg-[#D45C0A]">
            Register now <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </LegacyPage>
  );
}
