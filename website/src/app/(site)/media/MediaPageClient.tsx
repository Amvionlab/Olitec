"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  AlertTriangle,
  Newspaper,
  RefreshCw,
  ImagePlus,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { fileToUpload } from "@/lib/api";
import { getStoredUser, type UserProfile } from "@/services/auth";
import {
  createMediaItem,
  deleteMediaItem,
  getMediaItems,
  mediaPictureSrc,
  updateMediaItem,
  type MediaItem,
  type MediaType,
} from "@/services/media";

const PICTURE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const PICTURE_MAX_BYTES = 5 * 1024 * 1024;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-28" (date picker) → "28 Nov 2026" (shown on the card). */
function dateToLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : "";
}

/** "28 Nov 2026" → "2026-11-28", so an existing card's date opens in the picker; "" if it cannot be read. */
function labelToDate(label: string): string {
  const match = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/.exec(label.trim());
  if (!match) return "";
  const month = MONTHS.findIndex((m) => m.toLowerCase() === match[2].toLowerCase());
  if (month < 0) return "";
  return `${match[3]}-${String(month + 1).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
}

function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function MediaPageClient() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | MediaType>("all");
  const [user, setUser] = useState<UserProfile | null>(null);

  // Add/Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [pasteType, setPasteType] = useState<MediaType>("article");
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteUrl, setPasteUrl] = useState("");
  const [pasteSource, setPasteSource] = useState("");
  const [pasteExcerpt, setPasteExcerpt] = useState("");
  const [pasteBadge, setPasteBadge] = useState("");
  // Item 7 (1 December review): each link card has the post's date and a picture.
  const [pasteDate, setPasteDate] = useState("");
  const [pictureFile, setPictureFile] = useState<File | null>(null);
  const [picturePreview, setPicturePreview] = useState<string | null>(null);
  const [removePicture, setRemovePicture] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Delete Confirmation Modal State
  const [deletingItem, setDeletingItem] = useState<MediaItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getMediaItems();
      setItems(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load media updates.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUser(getStoredUser());
    const onAuth = () => setUser(getStoredUser());
    window.addEventListener("olitec_auth_change", onAuth);

    void loadMedia();

    return () => window.removeEventListener("olitec_auth_change", onAuth);
  }, [loadMedia]);

  // Close open modals on Escape
  useEffect(() => {
    if (!showModal && !deletingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (deletingItem && !isDeleting) {
        setDeletingItem(null);
        setDeleteError(null);
      } else if (showModal && !isSubmitting) {
        setShowModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showModal, deletingItem, isDeleting, isSubmitting]);

  const isAdmin = user?.role === "admin";

  // Preview of a newly chosen picture (released when it changes or the form closes).
  useEffect(() => {
    if (!pictureFile) {
      setPicturePreview(null);
      return;
    }
    const url = URL.createObjectURL(pictureFile);
    setPicturePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pictureFile]);

  const choosePicture = (file: File | undefined) => {
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) {
      setFormError("Picture must be a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > PICTURE_MAX_BYTES) {
      setFormError("Picture must be 5 MB or smaller.");
      return;
    }
    setFormError(null);
    setPictureFile(file);
    setRemovePicture(false);
  };

  const resetPicture = () => {
    setPictureFile(null);
    setRemovePicture(false);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setPasteType("article");
    setPasteTitle("");
    setPasteUrl("");
    setPasteSource("");
    setPasteExcerpt("");
    setPasteBadge("");
    setPasteDate(todayIso());
    resetPicture();
    setFormError(null);
    setSaveSuccess(false);
    setShowModal(true);
  };

  const openEditModal = (item: MediaItem) => {
    setEditingItem(item);
    setPasteType(item.type);
    setPasteTitle(item.title);
    setPasteUrl(item.url);
    setPasteSource(item.source);
    setPasteExcerpt(item.excerpt);
    setPasteBadge(item.badge);
    setPasteDate(labelToDate(item.date));
    resetPicture();
    setFormError(null);
    setSaveSuccess(false);
    setShowModal(true);
  };

  const openDeleteModal = (item: MediaItem) => {
    if (!isAdmin) return;
    setDeleteError(null);
    setDeletingItem(item);
  };

  const confirmDelete = async () => {
    if (!isAdmin || !deletingItem || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteMediaItem(deletingItem.id);
      setItems((prev) => prev.filter((it) => it.id !== deletingItem.id));
      setDeletingItem(null);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : "Could not delete media item. Please try again.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteUrl.trim() || !pasteTitle.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setFormError(null);
    try {
      const picture = pictureFile ? await fileToUpload(pictureFile) : undefined;
      const date = pasteDate ? dateToLabel(pasteDate) : undefined;
      if (editingItem) {
        const updated = await updateMediaItem(editingItem.id, {
          type: pasteType,
          title: pasteTitle.trim(),
          url: pasteUrl.trim(),
          source: pasteSource.trim() || "Editorial",
          excerpt: pasteExcerpt.trim() || editingItem.excerpt,
          badge:
            pasteBadge.trim() ||
            (pasteType === "video"
              ? "Video Tour"
              : pasteType === "social"
              ? "Social Update"
              : "Article"),
          ...(date ? { date } : {}),
          ...(picture ? { picture } : removePicture ? { removePicture: true } : {}),
        });
        setItems((prev) =>
          prev.map((it) => (it.id === editingItem.id ? updated : it)),
        );
      } else {
        const created = await createMediaItem({
          type: pasteType,
          title: pasteTitle.trim(),
          url: pasteUrl.trim(),
          source: pasteSource.trim() || "Web Publication",
          excerpt:
            pasteExcerpt.trim() || "Published by Olitec corporate communications.",
          badge:
            pasteBadge.trim() ||
            (pasteType === "video"
              ? "Video"
              : pasteType === "social"
              ? "Social Update"
              : "Press Release"),
          ...(date ? { date } : {}),
          ...(picture ? { picture } : {}),
        });
        setItems((prev) => [created, ...prev]);
      }

      setSaveSuccess(true);
      setTimeout(() => {
        setSaveSuccess(false);
        setShowModal(false);
      }, 800);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to save media item. Check your admin session and try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredItems = items.filter(
    (item) => filter === "all" || item.type === filter,
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-8 py-10">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-[#E6E2D8] pb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#9A5508]">
            News & Editorial
          </p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold text-[#161E2C] tracking-tight">
            Olitec Media & Updates
          </h1>
          <p className="mt-2 max-w-2xl text-base text-[#3C424C]">
            Explore our latest articles, press releases, technical insights, and video demonstrations of Olitec hybrid inverters and LFP storage.
          </p>
        </div>

        {/* Add Media Button — ONLY visible to Admin */}
        {isAdmin && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full bg-gradient-to-r from-[#E8962C] to-[#F3BE48] px-5 py-2.5 text-xs font-bold text-[#161E2C] hover:brightness-105 transition shadow-sm cursor-pointer"
          >
            <Plus className="size-4" strokeWidth={2.5} />
            <span>Add Media Link</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="mt-8 flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: "All Content" },
            { id: "article", label: "Articles & Press" },
            { id: "video", label: "Videos" },
            { id: "social", label: "Social Updates" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              "rounded-full px-5 py-2 text-xs font-bold transition cursor-pointer",
              filter === tab.id
                ? "bg-[#161E2C] text-white shadow-xs"
                : "bg-slate-100 text-[#3C424C] hover:bg-slate-200",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-60 animate-pulse rounded-3xl border border-[#E6E2D8] bg-[#FFFDF9] p-6"
            >
              <div className="h-5 w-28 rounded-full bg-[#EFE9DD]" />
              <div className="mt-5 h-5 w-5/6 rounded bg-[#EFE9DD]" />
              <div className="mt-2 h-5 w-2/3 rounded bg-[#EFE9DD]" />
              <div className="mt-4 h-12 w-full rounded bg-[#F5F1E8]" />
            </div>
          ))}
        </div>
      ) : loadError ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-red-200 bg-red-50/60 px-6 py-12 text-center">
          <AlertTriangle className="size-8 text-red-600" />
          <p className="mt-3 text-sm font-bold text-[#161E2C]">Unable to load media updates</p>
          <p className="mt-1 max-w-md text-xs text-[#6B7280]">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadMedia()}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#161E2C] px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <RefreshCw className="size-3.5" />
            <span>Try Again</span>
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-dashed border-[#D8D1C3] bg-[#FFFDF9] px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[#FFF7EA] text-[#9A5508] border border-[#FFDDAA]">
            <Newspaper className="size-6" />
          </div>
          <p className="mt-4 text-base font-bold text-[#161E2C]">
            {items.length === 0 ? "No media updates published yet" : "No items in this category"}
          </p>
          <p className="mt-1 max-w-md text-xs text-[#6B7280]">
            {items.length === 0
              ? isAdmin
                ? "Publish press releases, articles, or videos using the button below."
                : "Check back soon for press releases, articles, and video stories from Olitec."
              : isAdmin
              ? "Switch tabs above or add a new media item under this category."
              : "Check another category tab above to view published media updates."}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E8962C] to-[#F3BE48] px-5 py-2.5 text-xs font-bold text-[#161E2C] hover:brightness-105 transition shadow-sm cursor-pointer"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              <span>Add Media Link</span>
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="group relative flex flex-col justify-between rounded-3xl border border-[#E6E2D8] bg-white p-6 shadow-xs transition hover:border-[#E8962C] hover:shadow-md"
            >
              <div>
                {item.pictureUrl && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={-1}
                    aria-hidden
                    className="-mx-2 -mt-2 mb-5 block aspect-[16/9] overflow-hidden rounded-2xl bg-[#F5F1E8]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mediaPictureSrc(item.pictureUrl) ?? undefined}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition duration-300 group-hover:scale-[1.02]"
                    />
                  </a>
                )}
                <div className="flex items-center justify-between text-xs text-[#6B7280]">
                  <span className="rounded-full bg-[#FFF7EA] px-3 py-1 font-bold text-[#9A5508] border border-[#FFDDAA]">
                    {item.badge}
                  </span>
                  <div className="flex items-center gap-2">
                    <span>{item.date}</span>

                    {/* Admin Actions: Edit & Delete (ONLY visible to Admin) */}
                    {isAdmin && (
                      <div className="ml-1 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit Media Item"
                          aria-label={`Edit ${item.title}`}
                          className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-[#161E2C] transition cursor-pointer"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openDeleteModal(item)}
                          title="Delete Media Item"
                          aria-label={`Delete ${item.title}`}
                          className="rounded-full p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <h2 className="mt-4 text-lg font-bold text-[#161E2C] leading-snug line-clamp-2">
                  {item.title}
                </h2>

                <p className="mt-3 text-xs leading-relaxed text-[#3C424C] line-clamp-3">
                  {item.excerpt}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#6B7280]">
                  {item.source}
                </span>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#9A5508] hover:underline"
                >
                  <span>Read / Watch</span>
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Admin Add/Edit Modal */}
      {showModal && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="media-modal-title"
        >
          <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-3xl border border-white bg-[#FFFAF2] p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => !isSubmitting && setShowModal(false)}
              aria-label="Close modal"
              className="absolute right-5 top-5 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <h3 id="media-modal-title" className="text-lg font-bold text-[#161E2C]">
              {editingItem ? "Edit Media Link" : "Add New Media Link"}
            </h3>
            <p className="mt-1 text-xs text-[#6B7280]">
              {editingItem
                ? "Update media article, video, or social post details below."
                : "Paste a URL from LinkedIn, Instagram, YouTube, or an external news article to display on the Media page."}
            </p>

            <form onSubmit={handleFormSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#161E2C] mb-1">
                  Content Type
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["article", "video", "social"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setPasteType(t)}
                      className={cn(
                        "rounded-xl py-2 text-xs font-bold capitalize transition cursor-pointer",
                        pasteType === t
                          ? "bg-[#161E2C] text-white"
                          : "bg-white border border-[#E6E2D8] text-[#3C424C]",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#161E2C] mb-1">
                  Title / Headline *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Olitec Inverter Feature in Power Magazine"
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#161E2C] mb-1">
                  Web URL Link *
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={pasteUrl}
                  onChange={(e) => setPasteUrl(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#161E2C] mb-1">
                    Source / Publisher
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. LinkedIn, YouTube"
                    value={pasteSource}
                    onChange={(e) => setPasteSource(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#161E2C] mb-1">
                    Badge Label
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Press Release"
                    value={pasteBadge}
                    onChange={(e) => setPasteBadge(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="media-date" className="block text-xs font-bold text-[#161E2C] mb-1">
                  Date of the post
                </label>
                <input
                  id="media-date"
                  type="date"
                  value={pasteDate}
                  max={todayIso()}
                  onChange={(e) => setPasteDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2.5 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                />
                {editingItem && !pasteDate && (
                  <p className="mt-1 text-[11px] text-[#6B7280]">Currently shown as &ldquo;{editingItem.date}&rdquo;. Pick a date to change it.</p>
                )}
              </div>

              <div>
                <span className="block text-xs font-bold text-[#161E2C] mb-1">Picture</span>
                {(() => {
                  const current = !removePicture && editingItem?.pictureUrl ? mediaPictureSrc(editingItem.pictureUrl) : null;
                  const shown = picturePreview ?? current;
                  return (
                    <div className="flex items-center gap-3">
                      <div className="flex aspect-[16/9] w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E6E2D8] bg-white">
                        {shown ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={shown} alt="Chosen picture" className="size-full object-cover" />
                        ) : (
                          <ImagePlus className="size-5 text-slate-400" aria-hidden />
                        )}
                      </div>
                      <div className="flex flex-col items-start gap-1.5">
                        <label className="cursor-pointer rounded-full border border-[#161E2C] px-3.5 py-1.5 text-xs font-semibold text-[#161E2C] transition hover:bg-[#161E2C] hover:text-white">
                          {shown ? "Change picture" : "Choose picture"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              choosePicture(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {shown && (
                          <button
                            type="button"
                            onClick={() => {
                              setPictureFile(null);
                              if (editingItem?.pictureUrl) setRemovePicture(true);
                            }}
                            className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove picture
                          </button>
                        )}
                        <span className="text-[11px] text-[#6B7280]">JPG, PNG or WebP, up to 5 MB. Shown 16:9.</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#161E2C] mb-1">
                  Excerpt / Brief Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Short summary of the story or article..."
                  value={pasteExcerpt}
                  onChange={(e) => setPasteExcerpt(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E2D8] bg-white px-3.5 py-2 text-xs text-[#161E2C] focus:outline-none focus:border-[#E8962C]"
                />
              </div>

              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {saveSuccess ? (
                <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-100 p-2.5 text-xs font-bold text-emerald-800">
                  <Check className="size-4" />
                  <span>{editingItem ? "Media item updated!" : "Media item published!"}</span>
                </div>
              ) : (
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setShowModal(false)}
                    className="rounded-full px-4 py-2 text-xs font-semibold text-[#6B7280] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-full bg-gradient-to-r from-[#E8962C] to-[#F3BE48] px-5 py-2 text-xs font-bold text-[#161E2C] shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                  >
                    {isSubmitting
                      ? "Saving..."
                      : editingItem
                      ? "Save Changes"
                      : "Publish to Media Page"}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal (replaces native browser alert) */}
      {deletingItem && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-media-title"
        >
          <div className="relative w-full max-w-md rounded-3xl border border-white bg-[#FFFAF2] p-6 shadow-2xl">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                setDeletingItem(null);
                setDeleteError(null);
              }}
              aria-label="Close delete dialog"
              className="absolute right-5 top-5 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition disabled:opacity-50 cursor-pointer"
            >
              <X className="size-4" />
            </button>

            <div className="flex items-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600">
                <AlertTriangle className="size-5" />
              </div>
              <div className="min-w-0 pr-6">
                <h3 id="delete-media-title" className="text-base font-bold text-[#161E2C]">
                  Delete media card permanently?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6B7280]">
                  This will permanently remove it from the database for all visitors and cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-[#E6E2D8] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                <span className="font-bold text-[#9A5508]">{deletingItem.badge}</span>
                <span>{deletingItem.source}</span>
              </div>
              <p className="mt-1 text-xs font-bold text-[#161E2C] line-clamp-2">
                {deletingItem.title}
              </p>
            </div>

            {deleteError && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setDeletingItem(null);
                  setDeleteError(null);
                }}
                className="rounded-full px-4 py-2 text-xs font-semibold text-[#6B7280] hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void confirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 disabled:opacity-60 transition cursor-pointer"
              >
                <Trash2 className="size-3.5" />
                <span>{isDeleting ? "Deleting..." : "Delete Permanently"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
