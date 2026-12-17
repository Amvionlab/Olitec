"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Package,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Edit2,
  Power,
  X,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { confirmDialog, notify } from "@/components/ui/Dialogs";
import {
  getAdminProducts,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  type AdminProduct,
} from "@/services/admin";
import { getStoredToken, clearStoredSession } from "@/services/auth";
import ProductManagementTabs from "@/components/admin/ProductManagementTabs";

/** Product types and phases from Olitec's product list (Olitec Web Support sheet, December 2026). */
const TYPES = ["LV Inverter", "HV Inverter", "AIO", "Battery"];
const PHASES: Record<string, string[]> = {
  "LV Inverter": ["Single", "Three"],
  "HV Inverter": ["Single", "Three"],
  AIO: ["Single", "Three"],
  Battery: ["LV", "HV", "AIO"],
};
const phaseLabel = (type: string, phase?: string | null) =>
  !phase ? "—" : type === "Battery" ? phase : `${phase} Phase`;

const formatWarranty = (months: number | null) => {
  if (!months) return null;
  if (months % 12 === 0) return `${months / 12} year${months === 12 ? "" : "s"} (${months} months)`;
  return `${months} months`;
};

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs focus:border-amber-500 focus:outline-none";

export default function ProductMasterPage() {
  const router = useRouter();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string>();

  // Form fields
  const [name, setName] = useState("");
  const [modelNumber, setModelNumber] = useState("");
  const [type, setType] = useState(TYPES[0]);
  const [phase, setPhase] = useState("");
  const [capacity, setCapacity] = useState("");
  const [warrantyMonths, setWarrantyMonths] = useState(""); // empty = not set
  const [priceInr, setPriceInr] = useState(0);
  const [shortDescription, setShortDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [productImage, setProductImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  const loadProducts = async () => {
    if (!getStoredToken()) {
      setLoading(false);
      router.replace("/login");
      return;
    }
    setLoading(true);
    try {
      setProducts(await getAdminProducts());
    } catch (err: any) {
      const msg = err?.message || "Failed to load products";
      if (msg.toLowerCase().includes("unauthorized") || msg.toLowerCase().includes("authentication required")) {
        clearStoredSession();
        router.replace("/login");
        return;
      }
      setMessage({ type: "error", text: msg });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The filter offers the four types plus any other type already saved, so every product can be found.
  const typeOptions = useMemo(
    () => [...TYPES, ...[...new Set(products.map((p) => p.category))].filter((t) => t && !TYPES.includes(t)).sort()],
    [products],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        (!typeFilter || p.category === typeFilter) &&
        (!q || [p.model, p.name, p.category, p.capacity ?? ""].some((v) => v.toLowerCase().includes(q))),
    );
  }, [products, search, typeFilter]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) map[p.category] = (map[p.category] ?? 0) + 1;
    return map;
  }, [products]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setName("");
    setModelNumber("");
    setType(TYPES[0]);
    setPhase(PHASES[TYPES[0]][0]);
    setCapacity("");
    setWarrantyMonths("");
    setPriceInr(0);
    setShortDescription("");
    setIsActive(true);
    setProductImage(null);
    setImagePreview("");
    setFormError(undefined);
    setIsModalOpen(true);
  };

  const openEditModal = (p: AdminProduct) => {
    setEditingProduct(p);
    setName(p.name);
    setModelNumber(p.model);
    setType(p.category);
    setPhase(p.phase ?? "");
    setCapacity(p.capacity ?? "");
    setWarrantyMonths(p.warrantyMonths ? String(p.warrantyMonths) : "");
    setPriceInr(p.priceInr);
    setShortDescription(p.shortDescription || "");
    setIsActive(p.isActive);
    setProductImage(null);
    setImagePreview(p.imageUrl ?? "");
    setFormError(undefined);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !modelNumber.trim()) {
      setFormError("Please enter the product name and model number.");
      return;
    }
    const months = warrantyMonths.trim() ? Number(warrantyMonths) : null;
    if (months !== null && (!Number.isInteger(months) || months < 1 || months > 360)) {
      setFormError("Warranty must be a whole number of months (1–360), or left empty until Olitec confirms it.");
      return;
    }

    setSaving(true);
    setFormError(undefined);
    try {
      const productData = {
        name: name.trim(),
        modelNumber: modelNumber.trim(),
        category: type,
        phase,
        capacity: capacity.trim(),
        warrantyMonths: months,
        priceInr: Number(priceInr) || 0,
        shortDescription: shortDescription.trim(),
        description: editingProduct?.description ?? "",
        isActive,
        image: productImage,
      };
      if (editingProduct) {
        await updateAdminProduct(editingProduct.numericId, productData);
        notify(`${productData.modelNumber} updated.`, "success");
      } else {
        await createAdminProduct(productData);
        notify(`${productData.modelNumber} added to Product Master.`, "success");
      }
      setIsModalOpen(false);
      await loadProducts();
    } catch (err: any) {
      setFormError(err?.message || "Error saving product.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (p: AdminProduct) => {
    if (p.isActive) {
      const ok = await confirmDialog({
        title: `Deactivate ${p.model}?`,
        message: "Customers can no longer register this model, and no new serial numbers can be added for it. You can activate it again later.",
        confirmLabel: "Deactivate",
        danger: true,
      });
      if (!ok) return;
    }
    try {
      if (p.isActive) await deleteAdminProduct(p.numericId);
      else
        await updateAdminProduct(p.numericId, {
          name: p.name,
          modelNumber: p.model,
          category: p.category,
          phase: p.phase ?? "",
          capacity: p.capacity ?? "",
          warrantyMonths: p.warrantyMonths,
          priceInr: p.priceInr,
          shortDescription: p.shortDescription,
          description: p.description,
          isActive: true,
        });
      notify(`${p.model} ${p.isActive ? "deactivated" : "activated"}.`, "success");
      loadProducts();
    } catch (err: any) {
      notify(err?.message || "Could not change the product status.", "error");
    }
  };

  const notSet = products.filter((p) => p.isActive && !p.warrantyMonths).length;

  return (
    <div className="space-y-6">
      <ProductManagementTabs />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Product Master</h2>
            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">{products.length} Products</span>
          </div>
          <p className="text-xs text-slate-500">Olitec models that customers can register a warranty for.</p>
        </div>
        <button
          onClick={openCreateModal}
          className="flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400"
        >
          <Plus size={16} />
          <span>Add New Product</span>
        </button>
      </div>

      {notSet > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong>Warranty period not set for {notSet} model{notSet === 1 ? "" : "s"}.</strong> Enter it from Olitec&rsquo;s warranty terms (Edit). A
            customer registration for these models cannot be confirmed until it is set.
          </span>
        </div>
      )}

      {message && (
        <div
          className={`flex items-center justify-between rounded-xl p-4 text-xs font-medium ${
            message.type === "success" ? "border border-emerald-200 bg-emerald-50 text-emerald-800" : "border border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {message.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
          <button onClick={() => setMessage(null)} className="text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Search and type filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-3 text-slate-400" size={16} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by model, name or capacity (e.g. OLI-1H3L, All in One, 5 kW)"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs text-slate-900 placeholder-slate-400 transition focus:border-amber-500 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by type"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-amber-500 focus:bg-white focus:outline-none"
          >
            <option value="">All Types ({products.length})</option>
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {t} ({counts[t] ?? 0})
              </option>
            ))}
          </select>
          <button onClick={loadProducts} className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100" title="Reload products">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Product table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4">S.No</th>
                <th className="px-5 py-4">Model Number</th>
                <th className="px-5 py-4">Picture</th>
                <th className="px-5 py-4">Product Name</th>
                <th className="px-5 py-4">Type</th>
                <th className="px-5 py-4">Phase</th>
                <th className="px-5 py-4">Capacity</th>
                <th className="px-5 py-4">Warranty</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-10 text-center text-slate-400">
                    <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
                    <p className="mt-2">Loading products…</p>
                  </td>
                </tr>
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-10 text-center text-slate-400">
                    {products.length ? "No products match this search or type." : 'No products yet. Click "Add New Product" to add a model.'}
                  </td>
                </tr>
              ) : (
                visible.map((p, index) => {
                  const warranty = formatWarranty(p.warrantyMonths);
                  return (
                    <tr key={p.id} className={p.isActive ? "hover:bg-slate-50/70" : "bg-slate-50/60 text-slate-400"}>
                      <td className="px-5 py-4 text-sm font-semibold text-slate-500">{index + 1}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-mono font-bold text-slate-900">{p.model}</td>
                      <td className="px-5 py-4">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-contain"
                            onError={(e) => {
                              e.currentTarget.style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100">
                            <Package size={20} className="text-slate-400" />
                          </div>
                        )}
                      </td>
                      <td className="min-w-[200px] px-5 py-4 font-semibold text-slate-800">{p.name}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{p.category}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{phaseLabel(p.category, p.phase)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600">{p.capacity || "—"}</td>
                      <td className="whitespace-nowrap px-5 py-4">
                        {warranty ? (
                          <span className="font-medium text-slate-700">{warranty}</span>
                        ) : (
                          <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Not set
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        {p.isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 size={12} /> Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            <XCircle size={12} /> Inactive
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openEditModal(p)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" title="Edit product">
                            <Edit2 size={15} />
                          </button>
                          <button
                            onClick={() => handleToggleActive(p)}
                            className={`rounded-lg p-1.5 ${p.isActive ? "text-red-500 hover:bg-red-50" : "text-emerald-600 hover:bg-emerald-50"}`}
                            title={p.isActive ? "Deactivate product" : "Activate product"}
                          >
                            <Power size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / edit modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setIsModalOpen(false)} />
          <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Package className="text-amber-500" size={20} />
                <h3 className="font-bold text-slate-900">{editingProduct ? `Edit ${editingProduct.model}` : "Add Product to Master"}</h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="rounded-lg p-1 text-slate-400 hover:text-slate-600" aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label htmlFor="pm-name" className="block text-xs font-semibold text-slate-700">Product Name *</label>
                <input
                  id="pm-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Single Phase Hybrid 3 kW Low Voltage Inverter"
                  required
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pm-model" className="block text-xs font-semibold text-slate-700">Model Number *</label>
                  <input
                    id="pm-model"
                    value={modelNumber}
                    onChange={(e) => setModelNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. OLI-1H3L"
                    required
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label htmlFor="pm-capacity" className="block text-xs font-semibold text-slate-700">Capacity</label>
                  <input id="pm-capacity" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 3 kW or 7 kWh" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pm-type" className="block text-xs font-semibold text-slate-700">Type *</label>
                  <select
                    id="pm-type"
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setPhase(PHASES[e.target.value]?.[0] ?? "");
                    }}
                    className={inputClass}
                  >
                    {[...TYPES, ...(TYPES.includes(type) ? [] : [type])].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="pm-phase" className="block text-xs font-semibold text-slate-700">Phase</label>
                  <select id="pm-phase" value={phase} onChange={(e) => setPhase(e.target.value)} className={inputClass}>
                    <option value="">—</option>
                    {[...(PHASES[type] ?? []), ...(phase && !(PHASES[type] ?? []).includes(phase) ? [phase] : [])].map((ph) => (
                      <option key={ph} value={ph}>
                        {phaseLabel(type, ph)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pm-warranty" className="block text-xs font-semibold text-slate-700">Warranty (Months)</label>
                  <input
                    id="pm-warranty"
                    type="number"
                    min="1"
                    max="360"
                    step="1"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    placeholder="Not set"
                    className={inputClass}
                  />
                  <p className="mt-1 text-[10px] text-slate-500">From Olitec&rsquo;s warranty terms. Leave empty until confirmed.</p>
                </div>
                <div>
                  <label htmlFor="pm-price" className="block text-xs font-semibold text-slate-700">Price (INR, optional)</label>
                  <input id="pm-price" type="number" min="0" value={priceInr} onChange={(e) => setPriceInr(Number(e.target.value))} className={inputClass} />
                </div>
              </div>

              <div>
                <label htmlFor="pm-desc" className="block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  id="pm-desc"
                  rows={2}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Short description shown with the product"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="pm-image" className="block text-xs font-semibold text-slate-700">Product Image</label>
                <input
                  id="pm-image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setProductImage(file);
                      setImagePreview(URL.createObjectURL(file));
                    }
                  }}
                  className="mt-2 w-full rounded-xl border border-slate-300 p-2 text-xs"
                />
                {imagePreview && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagePreview} alt="Product preview" className="mt-3 h-32 w-32 rounded-lg border object-contain" />
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isActiveCheck"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded text-amber-500 focus:ring-amber-400"
                />
                <label htmlFor="isActiveCheck" className="text-xs font-medium text-slate-700">
                  Active (customers can register this model)
                </label>
              </div>

              {formError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 shadow-sm transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {saving ? "Saving…" : editingProduct ? "Save Changes" : "Create Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
