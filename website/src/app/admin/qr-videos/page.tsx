"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, QrCode, Save } from "lucide-react";
import { getQrVideos, updateQrVideo, type QrVideo } from "@/services/admin-warranty-requests";

/**
 * The printed warranty card has three QR codes: olitec.in/qr/warranty (the registration form) and two
 * video pages, /qr/video-demo1 and /qr/feedback1. This sets the video each of those pages plays.
 */
export default function QrVideosPage() {
  const [videos, setVideos] = useState<QrVideo[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<string>();

  const apply = (list: QrVideo[]) => {
    setVideos(list);
    setDrafts(Object.fromEntries(list.map((v) => [v.code, v.url ?? ""])));
  };

  useEffect(() => {
    getQrVideos().then(apply).catch((e) => setError(e.message));
  }, []);

  async function save(code: string) {
    setSaving(code);
    setError(undefined);
    setSaved(undefined);
    try {
      apply(await updateQrVideo(code, drafts[code] ?? ""));
      setSaved(code);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(undefined);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><QrCode className="text-amber-500" /> Warranty Card QR Videos</h1>
        <p className="mt-1 text-sm text-slate-500">
          The warranty card QR codes open <span className="font-mono">olitec.in/qr/warranty</span> (the registration form) and the two video
          pages below. Paste the video link for each page: YouTube, Vimeo, Google Drive or a video file link. Leave it empty to show
          &ldquo;Video coming soon&rdquo;.
        </p>
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!videos.length && !error && <Loader2 className="animate-spin text-slate-400" />}
      <div className="space-y-4">
        {videos.map((v) => (
          <div key={v.code} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-900">{v.label}</h2>
                <p className="font-mono text-xs text-slate-500">https://olitec.in{v.path}</p>
              </div>
              <a href={v.path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline">
                Open the page <ExternalLink size={13} />
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={drafts[v.code] ?? ""}
                onChange={(e) => { setDrafts({ ...drafts, [v.code]: e.target.value }); setSaved(undefined); }}
                maxLength={255}
                className="h-10 flex-1 rounded-xl border border-slate-300 px-3 font-mono text-sm focus:border-amber-500 focus:outline-none"
                placeholder="https://youtu.be/…"
              />
              <button
                onClick={() => save(v.code)}
                disabled={saving === v.code || (drafts[v.code] ?? "") === (v.url ?? "")}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {saving === v.code ? <Loader2 size={15} className="animate-spin" /> : saved === v.code ? <CheckCircle2 size={15} /> : <Save size={15} />}
                {saved === v.code ? "Saved" : "Save"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
