"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, QrCode, Save } from "lucide-react";
import { getQrLinks, updateQrLink, type QrLink } from "@/services/admin-warranty-requests";

/** The three QR codes printed on the paper warranty card point at olitec.in/qr/<code>; this sets where each one leads. */
export default function QrLinksPage() {
  const [links, setLinks] = useState<QrLink[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    getQrLinks()
      .then((l) => { setLinks(l); setDrafts(Object.fromEntries(l.map((x) => [x.code, x.url]))); })
      .catch((e) => setError(e.message));
  }, []);

  async function save(code: string) {
    setSaving(code);
    setError(undefined);
    setSaved(undefined);
    try {
      const l = await updateQrLink(code, drafts[code] ?? "");
      setLinks(l);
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
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><QrCode className="text-amber-500" /> Warranty Card QR Links</h1>
        <p className="mt-1 text-sm text-slate-500">
          The QR codes on the printed warranty card open <span className="font-mono">olitec.in/qr/…</span>. Set where each one leads: a page on this site
          (starting with /) or a full https:// link, such as a YouTube video.
        </p>
      </div>
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!links.length && !error && <Loader2 className="animate-spin text-slate-400" />}
      <div className="space-y-4">
        {links.map((l) => (
          <div key={l.code} className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-900">{l.label}</h2>
                <p className="font-mono text-xs text-slate-500">https://olitec.in{l.path}</p>
              </div>
              <a href={l.path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline">
                Test the redirect <ExternalLink size={13} />
              </a>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                value={drafts[l.code] ?? ""}
                onChange={(e) => { setDrafts({ ...drafts, [l.code]: e.target.value }); setSaved(undefined); }}
                maxLength={255}
                className="h-10 flex-1 rounded-xl border border-slate-300 px-3 font-mono text-sm focus:border-amber-500 focus:outline-none"
                placeholder="/warranties/register or https://youtu.be/…"
              />
              <button
                onClick={() => save(l.code)}
                disabled={saving === l.code || drafts[l.code] === l.url}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {saving === l.code ? <Loader2 size={15} className="animate-spin" /> : saved === l.code ? <CheckCircle2 size={15} /> : <Save size={15} />}
                {saved === l.code ? "Saved" : "Save"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
