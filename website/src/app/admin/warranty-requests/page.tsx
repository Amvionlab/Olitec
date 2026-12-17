"use client";

import { confirmDialog } from "@/components/ui/Dialogs";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock3, Loader2, RefreshCw, Search, ShieldCheck, X, XCircle } from "lucide-react";
import {
  approveWarrantyRequest,
  fetchRequestPhoto,
  getWarrantyRequest,
  listWarrantyRequests,
  rejectWarrantyRequest,
  type AdminAddress,
  type RequestStatus,
  type WarrantyRequestDetail,
  type WarrantyRequestSummary,
} from "@/services/admin-warranty-requests";

const statusStyle: Record<RequestStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};
const statusLabel: Record<RequestStatus, string> = { pending: "Pending", approved: "Confirmed", rejected: "Rejected" };

const fmtDate = (d?: string | null) =>
  d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const fmtAddress = (a: AdminAddress) => `${a.address}, ${a.city}, ${a.state} - ${a.pincode}`;

function Badge({ status }: { status: RequestStatus }) {
  return <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusStyle[status]}`}>{statusLabel[status]}</span>;
}

function Photo({ requestId, fileId, label }: { requestId: number; fileId: number | null; label: string }) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!fileId) return;
    let objectUrl: string | undefined;
    fetchRequestPhoto(requestId, fileId).then((u) => setUrl((objectUrl = u))).catch(() => setFailed(true));
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [requestId, fileId]);
  return (
    <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      {url ? (
        <a href={url} target="_blank" rel="noreferrer" title="Open full size">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={label} className="h-40 w-full object-cover" />
        </a>
      ) : (
        <div className="flex h-40 items-center justify-center text-xs text-slate-400">{failed || !fileId ? "No photo" : <Loader2 className="animate-spin" size={18} />}</div>
      )}
      <figcaption className="truncate px-3 py-2 text-xs font-medium text-slate-600">{label}</figcaption>
    </figure>
  );
}

function Detail({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [data, setData] = useState<WarrantyRequestDetail>();
  const [error, setError] = useState<string>();
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject">();

  useEffect(() => {
    setData(undefined);
    setRemark("");
    setError(undefined);
    getWarrantyRequest(id).then(setData).catch((e) => setError(e.message));
  }, [id]);

  async function act(kind: "approve" | "reject") {
    if (kind === "reject" && remark.trim().length < 3) {
      setError("Write the reason for rejecting; it is emailed to the customer.");
      return;
    }
    if (kind === "approve" && !(await confirmDialog({ title: `Confirm the warranty for ${data?.items.length} unit(s)?`, message: "Warranties start from the installation date and the customer is emailed.", confirmLabel: "Confirm warranty" }))) return;
    setBusy(kind);
    setError(undefined);
    try {
      setData(kind === "approve" ? await approveWarrantyRequest(id, remark) : await rejectWarrantyRequest(id, remark));
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40" onClick={onClose}>
      <aside className="h-full w-full max-w-3xl overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-slate-500">{data?.requestNumber}</p>
            <h2 className="text-xl font-bold text-slate-900">{data?.customerName ?? "Loading…"}</h2>
            {data && <p className="mt-1 text-xs text-slate-500">Submitted {fmtDate(data.createdAt)}</p>}
          </div>
          <div className="flex items-center gap-3">
            {data && <Badge status={data.status} />}
            <button onClick={onClose} className="rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
          </div>
        </div>

        {error && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        {!data && !error && <Loader2 className="mx-auto mt-20 animate-spin text-slate-400" />}

        {data && (
          <div className="space-y-6 text-sm">
            <section className="grid gap-4 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2">
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Customer</h3>
                <p>{data.mobile} · {data.email}</p>
                <p className="mt-1 text-slate-600">{fmtAddress(data.customerAddress)}</p>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Installation</h3>
                <p><strong>{fmtDate(data.installationDate)}</strong> by {data.installerName} ({data.installerContact})</p>
                <p className="mt-1 text-slate-600">{fmtAddress(data.installerAddress)}</p>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Products ({data.items.length})</h3>
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr><th className="px-3 py-2">Serial number</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Model</th><th className="px-3 py-2">Warranty</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((i) => (
                      <tr key={i.id}>
                        <td className="px-3 py-2 font-mono">{i.serialNumber}</td>
                        <td className="px-3 py-2">{i.productType}</td>
                        <td className="px-3 py-2"><span className="font-mono">{i.model}</span><span className="block text-xs text-slate-500">{i.productName}</span></td>
                        <td className="px-3 py-2 text-xs">{i.warrantyNumber ? <><span className="font-mono font-bold">{i.warrantyNumber}</span><span className="block text-slate-500">until {fmtDate(i.validUntil)}</span></> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Photos</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Photo requestId={data.id} fileId={data.installationPhotoId} label="Installation" />
                {data.items.map((i) => <Photo key={i.id} requestId={data.id} fileId={i.photoId} label={`Label · ${i.serialNumber}`} />)}
              </div>
            </section>

            {data.status === "pending" ? (
              <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <label htmlFor="remark" className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">Remark (required to reject; sent to the customer)</label>
                <textarea id="remark" rows={2} maxLength={500} value={remark} onChange={(e) => setRemark(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none" placeholder="e.g. Serial number label photo is not readable" />
                <div className="mt-3 flex flex-wrap justify-end gap-3">
                  <button onClick={() => act("reject")} disabled={!!busy} className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-300 bg-white px-5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">
                    {busy === "reject" ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={16} />} Reject
                  </button>
                  <button onClick={() => act("approve")} disabled={!!busy} className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                    {busy === "approve" ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Confirm warranty
                  </button>
                </div>
              </section>
            ) : (
              <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-slate-600">
                {statusLabel[data.status]} on {fmtDate(data.reviewedAt)}{data.adminRemark ? ` · ${data.adminRemark}` : ""}
              </p>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

export default function WarrantyRequestsPage() {
  const [status, setStatus] = useState<"" | RequestStatus>("pending");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<WarrantyRequestSummary[]>([]);
  const [counts, setCounts] = useState<Partial<Record<RequestStatus, number>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [openId, setOpenId] = useState<number>();

  const load = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const res = await listWarrantyRequests(status || undefined, search);
      setItems(res.items);
      setCounts(res.counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load registrations");
    } finally {
      setLoading(false);
    }
    // search is applied on submit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const tabs: { key: "" | RequestStatus; label: string; count?: number }[] = [
    { key: "pending", label: "Pending", count: counts.pending },
    { key: "approved", label: "Confirmed", count: counts.approved },
    { key: "rejected", label: "Rejected", count: counts.rejected },
    { key: "", label: "All" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><ShieldCheck className="text-amber-500" /> Warranty Registrations</h1>
          <p className="mt-1 text-sm text-slate-500">Registrations from the website form. Check the photos, then confirm to start the warranty.</p>
        </div>
        <button onClick={load} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-2xl border border-slate-200 bg-white p-1">
          {tabs.map((t) => (
            <button key={t.label} onClick={() => setStatus(t.key)} className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${status === t.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
              {t.label}{t.count !== undefined && <span className="ml-1.5 opacity-70">{t.count}</span>}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); load(); }} className="relative w-full sm:w-80">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, mobile, serial, WRG number" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none" />
        </form>
      </div>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Registration</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Serial numbers</th>
              <th className="px-4 py-3">Installed</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((r) => (
              <tr key={r.id} onClick={() => setOpenId(r.id)} className="cursor-pointer hover:bg-amber-50/40">
                <td className="px-4 py-3"><span className="font-mono text-xs font-bold">{r.requestNumber}</span><span className="block text-xs text-slate-500">{fmtDate(r.createdAt)}</span></td>
                <td className="px-4 py-3"><span className="font-semibold text-slate-900">{r.customerName}</span><span className="block text-xs text-slate-500">{r.mobile} · {r.city}, {r.state}</span></td>
                <td className="px-4 py-3 font-mono text-xs">{r.serials.slice(0, 3).join(", ")}{r.serials.length > 3 && ` +${r.serials.length - 3}`}</td>
                <td className="px-4 py-3 text-xs">{fmtDate(r.installationDate)}<span className="block text-slate-500">{r.installerName}</span></td>
                <td className="px-4 py-3"><Badge status={r.status} /></td>
              </tr>
            ))}
            {!loading && !items.length && (
              <tr><td colSpan={5} className="px-4 py-14 text-center text-sm text-slate-500"><Clock3 className="mx-auto mb-2 text-slate-300" />No registrations here.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {openId && <Detail id={openId} onClose={() => setOpenId(undefined)} onChanged={load} />}
    </div>
  );
}
