"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

/**
 * In-app replacements for window.alert / window.confirm (the browser's own boxes look foreign and
 * block the page). <DialogHost /> is mounted once in the root layout.
 *
 *   notify("Saved");                              // toast, closes by itself
 *   notify("Could not save", "error");
 *   if (await confirmDialog({ title: "Delete?", message: "…", danger: true })) { … }
 */

type Tone = "success" | "error" | "info";
interface Toast { id: number; message: string; tone: Tone }
interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
interface PendingConfirm extends ConfirmOptions { resolve: (ok: boolean) => void }

let state: { toasts: Toast[]; confirm: PendingConfirm | null } = { toasts: [], confirm: null };
const listeners = new Set<() => void>();
const emit = (next: typeof state) => {
  state = next;
  listeners.forEach((l) => l());
};
let nextId = 1;

export function notify(message: string, tone: Tone = "info") {
  const id = nextId++;
  emit({ ...state, toasts: [...state.toasts, { id, message, tone }].slice(-4) });
  setTimeout(() => dismiss(id), tone === "error" ? 7000 : 4000);
}

function dismiss(id: number) {
  emit({ ...state, toasts: state.toasts.filter((t) => t.id !== id) });
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  state.confirm?.resolve(false);
  return new Promise((resolve) => emit({ ...state, confirm: { ...options, resolve } }));
}

function closeConfirm(ok: boolean) {
  state.confirm?.resolve(ok);
  emit({ ...state, confirm: null });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getSnapshot = () => state;
const serverSnapshot = { toasts: [], confirm: null } as typeof state;

const toneStyle: Record<Tone, { box: string; icon: typeof Info }> = {
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-900", icon: CheckCircle2 },
  error: { box: "border-red-200 bg-red-50 text-red-900", icon: XCircle },
  info: { box: "border-slate-200 bg-white text-slate-900", icon: Info },
};

export function DialogHost() {
  const { toasts, confirm } = useSyncExternalStore(subscribe, getSnapshot, () => serverSnapshot);
  const confirmButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!confirm) return;
    confirmButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeConfirm(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm]);

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-4 z-[200] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => {
          const { box, icon: Icon } = toneStyle[t.tone];
          return (
            <div key={t.id} role={t.tone === "error" ? "alert" : "status"} className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg ${box}`}>
              <Icon size={18} className="mt-0.5 shrink-0" />
              <span className="flex-1">{t.message}</span>
              <button onClick={() => dismiss(t.id)} className="shrink-0 rounded-full p-0.5 opacity-60 hover:opacity-100" aria-label="Close">
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>

      {confirm && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-slate-950/50 p-4" onClick={() => closeConfirm(false)}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${confirm.danger ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"}`}>
                <AlertTriangle size={20} />
              </span>
              <div>
                <h2 id="confirm-title" className="text-base font-bold text-slate-900">{confirm.title}</h2>
                {confirm.message && <p className="mt-1 text-sm text-slate-600">{confirm.message}</p>}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button onClick={() => closeConfirm(false)} className="h-10 rounded-xl border border-slate-300 px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                {confirm.cancelLabel ?? "Cancel"}
              </button>
              <button
                ref={confirmButton}
                onClick={() => closeConfirm(true)}
                className={`h-10 rounded-xl px-5 text-sm font-bold text-white ${confirm.danger ? "bg-red-600 hover:bg-red-700" : "bg-slate-900 hover:bg-slate-800"}`}
              >
                {confirm.confirmLabel ?? "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
