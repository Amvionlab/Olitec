"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, Clock3, Loader2, Plus, Trash2, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { validateEmail, validateMobile, validateName } from "@/lib/validation";
import {
  getPincode,
  getStatePincodes,
  getStates,
  lookupSerial,
  preparePhoto,
  submitWarrantyRegistration,
  type AddressValue,
  type SerialProduct,
  type WarrantyRegistrationResult,
} from "@/services/warranty-registration";

/**
 * Warranty registration (Olitec web support sheet, December 2026):
 *  1. Customer details: name, phone, email, install address (State → Pincode → City, then address).
 *  2. Products: serial numbers (one line each); product type and model come from Olitec's serial records.
 *  3. Installation: date within the last 60 days, installer (EPC contractor), contact and address.
 *  4. Documents: one installation photo and a photo of each serial-number label.
 * The registration is saved as Pending; Olitec confirms it and the warranty then starts.
 */

const WINDOW_DAYS = 60;
const MAX_UNITS = 10;
const PHOTO_MAX_BYTES = 15 * 1024 * 1024; // before the in-browser resize

const steps = [
  { title: "Customer Details", description: "Your contact details and install address" },
  { title: "Product Registration", description: "Serial numbers of the installed products" },
  { title: "Installation Details", description: "When and by whom the system was installed" },
  { title: "Document Upload", description: "Installation and serial-number photos" },
];

const emptyAddress: AddressValue = { state: "", pincode: "", city: "", address: "" };

interface UnitRow {
  key: number;
  serial: string;
  status: "idle" | "checking" | "valid" | "invalid";
  message?: string;
  product?: SerialProduct;
  photo: File | null;
}

type Errors = Record<string, string | undefined>;

const inputClass =
  "block h-11 w-full rounded-[12px] border bg-white px-4 text-[15px] text-ink placeholder:text-muted/70 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-slate-50 disabled:text-slate-400";

const istDate = (offsetDays = 0) => new Date(Date.now() + 5.5 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);

function Field({ id, label, required, error, hint, className, children }: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm font-semibold text-ink">
        {label}
        {required && <span className="ml-0.5 text-brand-600" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-red-600">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>
      )}
    </div>
  );
}

const border = (error?: string) => (error ? "border-red-500" : "border-[#b7b7b7]");

/** State dropdown → Pincode (searchable, filtered by state) → City dropdown → Address. */
function AddressFields({ prefix, value, onChange, errors, addressLabel }: {
  prefix: string;
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  errors: Errors;
  addressLabel: string;
}) {
  const listId = useId();
  const [states, setStates] = useState<string[]>([]);
  const [pins, setPins] = useState<string[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [pinMessage, setPinMessage] = useState<string>();
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    getStates().then(setStates).catch(() => setPinMessage("Could not load the state list. Please refresh the page."));
  }, []);

  useEffect(() => {
    setPins([]);
    if (value.state) getStatePincodes(value.state).then(setPins).catch(() => undefined);
  }, [value.state]);

  useEffect(() => {
    setCities([]);
    setPinMessage(undefined);
    if (!/^[1-9]\d{5}$/.test(value.pincode)) return;
    getPincode(value.pincode)
      .then((info) => {
        if (latest.current.pincode !== info.pincode) return;
        if (latest.current.state && info.state !== latest.current.state) {
          setPinMessage(`Pincode ${info.pincode} is in ${info.state}, not ${latest.current.state}.`);
          return;
        }
        setCities(info.cities);
        const city = info.cities.includes(latest.current.city) ? latest.current.city : info.cities.length === 1 ? info.cities[0] : "";
        if (!latest.current.state || city !== latest.current.city) onChange({ ...latest.current, state: info.state, city });
      })
      .catch(() => {
        if (latest.current.pincode === value.pincode) setPinMessage("This pincode is not in the India Post list. Please check it.");
      });
    // onChange is a fresh closure each render; the pincode is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.pincode]);

  const err = (k: string) => errors[`${prefix}.${k}`];
  return (
    <div className="grid gap-x-5 gap-y-5 sm:grid-cols-3">
      <Field id={`${prefix}-state`} label="State" required error={err("state")}>
        <select
          id={`${prefix}-state`}
          value={value.state}
          onChange={(e) => onChange({ state: e.target.value, pincode: "", city: "", address: value.address })}
          className={cn(inputClass, border(err("state")))}
        >
          <option value="">Select state</option>
          {states.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      <Field id={`${prefix}-pincode`} label="Pincode" required error={err("pincode") || pinMessage} hint={value.state ? "Type or pick from the list" : "Select the state first"}>
        <input
          id={`${prefix}-pincode`}
          list={listId}
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="6-digit pincode"
          value={value.pincode}
          disabled={!value.state}
          onChange={(e) => onChange({ ...value, pincode: e.target.value.replace(/\D/g, "").slice(0, 6), city: "" })}
          className={cn(inputClass, border(err("pincode") || pinMessage))}
        />
        <datalist id={listId}>{pins.map((p) => <option key={p} value={p} />)}</datalist>
      </Field>
      <Field id={`${prefix}-city`} label="City" required error={err("city")}>
        <select
          id={`${prefix}-city`}
          value={value.city}
          disabled={!cities.length}
          onChange={(e) => onChange({ ...value, city: e.target.value })}
          className={cn(inputClass, border(err("city")))}
        >
          <option value="">{cities.length ? "Select city" : "Enter pincode first"}</option>
          {cities.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </Field>
      <Field id={`${prefix}-address`} label={addressLabel} required error={err("address")} className="sm:col-span-3">
        <textarea
          id={`${prefix}-address`}
          rows={2}
          maxLength={500}
          placeholder="House / building, street, area"
          value={value.address}
          onChange={(e) => onChange({ ...value, address: e.target.value })}
          className={cn(inputClass, "h-auto py-3", border(err("address")))}
        />
      </Field>
    </div>
  );
}

function PhotoPicker({ id, file, onChange, error, label }: { id: string; file: File | null; onChange: (f: File | null) => void; error?: string; label: string }) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) return setPreview(undefined);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div>
      <label
        htmlFor={id}
        className={cn(
          "flex min-h-28 cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed bg-slate-50/60 p-3 transition hover:border-brand-400 hover:bg-brand-50/40",
          error ? "border-red-400" : "border-slate-300",
        )}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-20 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-white text-slate-400"><Camera size={28} /></span>
        )}
        <span className="min-w-0 text-sm">
          <span className="block font-semibold text-ink">{label}</span>
          <span className="block truncate text-xs text-muted">{file ? file.name : "Tap to take or choose a photo (JPG, PNG)"}</span>
        </span>
        {file && (
          <button type="button" onClick={(e) => { e.preventDefault(); onChange(null); }} className="ml-auto rounded-full p-1.5 text-slate-400 hover:bg-white hover:text-red-600" aria-label="Remove photo">
            <X size={16} />
          </button>
        )}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => { onChange(e.target.files?.[0] ?? null); e.target.value = ""; }}
      />
      {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function WarrantyRegistrationForm({ defaultSerial = "" }: { defaultSerial?: string } = {}) {
  const [step, setStep] = useState(1);
  const [customer, setCustomer] = useState({ name: "", mobile: "", email: "" });
  const [customerAddress, setCustomerAddress] = useState<AddressValue>(emptyAddress);
  const nextKey = useRef(1);
  const [units, setUnits] = useState<UnitRow[]>([{ key: 0, serial: defaultSerial, status: "idle", photo: null }]);
  const [installation, setInstallation] = useState({ date: "", installer: "", contact: "" });
  const [installerAddress, setInstallerAddress] = useState<AddressValue>(emptyAddress);
  const [installationPhoto, setInstallationPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<WarrantyRegistrationResult>();
  const topRef = useRef<HTMLDivElement>(null);

  // A serial from the link (?serial=) is checked straight away, so its model shows on step 2.
  useEffect(() => {
    if (defaultSerial) checkSerial(0, defaultSerial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (done) topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [done]);

  const today = istDate();
  const earliest = istDate(-WINDOW_DAYS);

  function setUnit(key: number, patch: Partial<UnitRow>) {
    setUnits((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function checkSerial(key: number, raw: string) {
    const serial = raw.trim().toUpperCase().replace(/\s+/g, "");
    if (!serial) return setUnit(key, { status: "idle", message: undefined, product: undefined });
    if (units.some((u) => u.key !== key && u.serial.trim().toUpperCase().replace(/\s+/g, "") === serial)) {
      return setUnit(key, { status: "invalid", message: "This serial number is already added above.", product: undefined });
    }
    setUnit(key, { status: "checking", message: undefined, product: undefined });
    const result = await lookupSerial(serial);
    setUnits((rows) =>
      rows.map((r) => {
        if (r.key !== key || r.serial.trim().toUpperCase().replace(/\s+/g, "") !== serial) return r;
        return result.ok
          ? { ...r, serial: result.data.serialNumber, status: "valid", product: result.data, message: undefined }
          : { ...r, status: "invalid", product: undefined, message: result.message };
      }),
    );
  }

  function validateAddress(prefix: string, a: AddressValue, e: Errors) {
    if (!a.state) e[`${prefix}.state`] = "Select the state.";
    if (!/^[1-9]\d{5}$/.test(a.pincode)) e[`${prefix}.pincode`] = "Enter a 6-digit pincode.";
    if (!a.city) e[`${prefix}.city`] = "Select the city.";
    if (a.address.trim().length < 5) e[`${prefix}.address`] = "Enter the full address.";
  }

  function validateStep(n: number): Errors {
    const e: Errors = {};
    if (n === 1) {
      e.name = validateName(customer.name);
      e.mobile = validateMobile(customer.mobile);
      e.email = validateEmail(customer.email);
      validateAddress("customer", customerAddress, e);
    }
    if (n === 2) {
      units.forEach((u) => {
        if (!u.serial.trim()) e[`unit.${u.key}`] = "Enter the serial number.";
        else if (u.status === "checking") e[`unit.${u.key}`] = "Checking this serial number…";
        else if (u.status !== "valid") e[`unit.${u.key}`] = u.message || "Check this serial number.";
      });
    }
    if (n === 3) {
      if (!installation.date) e.date = "Select the installation date.";
      else if (installation.date > today) e.date = "Installation date cannot be in the future.";
      else if (installation.date < earliest) e.date = `Warranty must be registered within ${WINDOW_DAYS} days of installation.`;
      if (installation.installer.trim().length < 2) e.installer = "Enter the installer / EPC contractor name.";
      if (!/^\d{10,12}$/.test(installation.contact.replace(/\D/g, ""))) e.contact = "Enter a valid contact number.";
      validateAddress("installer", installerAddress, e);
    }
    if (n === 4) {
      const checkPhoto = (f: File | null, label: string) =>
        !f ? `Add the ${label}.` : !f.type.startsWith("image/") ? "Please choose a photo (JPG or PNG)." : f.size > PHOTO_MAX_BYTES ? "This photo is larger than 15 MB." : undefined;
      e.installationPhoto = checkPhoto(installationPhoto, "installation photo");
      units.forEach((u) => (e[`photo.${u.key}`] = checkPhoto(u.photo, "serial number photo")));
    }
    for (const k of Object.keys(e)) if (!e[k]) delete e[k];
    return e;
  }

  function go(next: number) {
    if (next > step) {
      const e = validateStep(step);
      setErrors(e);
      if (Object.keys(e).length) {
        setFormError("Please correct the highlighted fields.");
        return;
      }
    }
    setFormError(undefined);
    setErrors({});
    setStep(next);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (step < 4) return go(step + 1);
    for (let n = 1; n <= 4; n++) {
      const e = validateStep(n);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(n);
        setFormError("Please correct the highlighted fields.");
        return;
      }
    }
    setSubmitting(true);
    setFormError(undefined);
    try {
      const items = [];
      for (const u of units) items.push({ serialNumber: u.serial.trim(), serialPhoto: await preparePhoto(u.photo!) });
      const result = await submitWarrantyRegistration({
        customerName: customer.name.trim(),
        mobile: customer.mobile.replace(/\D/g, ""),
        email: customer.email.trim(),
        customerAddress: { ...customerAddress, address: customerAddress.address.trim() },
        items,
        installationDate: installation.date,
        installerName: installation.installer.trim(),
        installerContact: installation.contact.replace(/\D/g, ""),
        installerAddress: { ...installerAddress, address: installerAddress.address.trim() },
        installationPhoto: await preparePhoto(installationPhoto!),
      });
      if (!result.ok) {
        setFormError(result.message);
        return;
      }
      setDone(result.data);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "One of the photos could not be read. Please choose it again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div ref={topRef} role="status" className="scroll-mt-28 space-y-4 py-6 text-center">
        <div className="mx-auto mb-2 flex size-16 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Clock3 size={34} />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Registration received</h2>
        <p className="mx-auto max-w-md text-sm text-slate-600">
          Registration number <strong className="font-mono text-slate-900">{done.requestNumber}</strong>. Olitec will check the details and
          photos and confirm your warranty. We have sent a confirmation to your email.
        </p>
        <ul className="mx-auto max-w-md divide-y divide-slate-100 rounded-2xl border border-slate-200 text-left text-sm">
          {done.items.map((i) => (
            <li key={i.serialNumber} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span className="font-mono text-slate-900">{i.serialNumber}</span>
              <span className="text-xs text-slate-500">{i.model} · {i.productType}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
          <Link href="/warranty-status" className="inline-flex h-11 items-center gap-2 rounded-full bg-slate-900 px-7 text-sm font-bold text-white hover:bg-slate-800">
            Check warranty status <ArrowRight size={16} />
          </Link>
          <button type="button" onClick={() => window.location.reload()} className="inline-flex h-11 items-center rounded-full border border-slate-300 bg-white px-7 text-sm font-bold text-slate-800 hover:bg-slate-50">
            Register more products
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div ref={topRef} className="mb-8 scroll-mt-28">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-500">STEP {step} OF 4</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{steps[step - 1].title}</h2>
            <p className="mt-1 text-sm text-slate-500">{steps[step - 1].description}</p>
          </div>
          <div className="text-2xl font-bold text-brand-600">{step * 25}%</div>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-500 transition-all duration-300" style={{ width: `${step * 25}%` }} />
        </div>
        <div className="mt-6 grid grid-cols-4 gap-2">
          {steps.map((s, i) => (
            <div key={s.title} className="text-center">
              <div className={cn("mx-auto flex size-9 items-center justify-center rounded-full text-sm font-bold", step > i ? "bg-brand-500 text-black" : "bg-slate-100 text-slate-400")}>
                {step > i + 1 ? <Check size={17} /> : i + 1}
              </div>
              <p className={cn("mt-2 hidden text-xs font-semibold sm:block", step > i ? "text-slate-900" : "text-slate-400")}>{s.title}</p>
            </div>
          ))}
        </div>
      </div>

      {step === 1 && (
        <section className="space-y-6">
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-3">
            <Field id="name" label="Customer Name" required error={errors.name}>
              <input id="name" autoComplete="name" placeholder="Full name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} className={cn(inputClass, border(errors.name))} />
            </Field>
            <Field id="mobile" label="Phone" required error={errors.mobile}>
              <input id="mobile" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} placeholder="10-digit mobile" value={customer.mobile} onChange={(e) => setCustomer({ ...customer, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })} className={cn(inputClass, border(errors.mobile))} />
            </Field>
            <Field id="email" label="Email" required error={errors.email}>
              <input id="email" type="email" autoComplete="email" placeholder="example@gmail.com" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} className={cn(inputClass, border(errors.email))} />
            </Field>
          </div>
          <div>
            <h3 className="mb-4 border-b border-[#e6e6e6] pb-3 text-base font-semibold text-black">Install Address</h3>
            <AddressFields prefix="customer" value={customerAddress} onChange={setCustomerAddress} errors={errors} addressLabel="Address" />
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4">
          <p className="text-sm text-slate-600">Enter each serial number exactly as printed on the product label, all in one line. The product type and model fill in automatically.</p>
          {units.map((u, index) => {
            const error = errors[`unit.${u.key}`] ?? (u.status === "invalid" ? u.message : undefined);
            return (
              <div key={u.key} className="rounded-2xl border border-slate-200 p-4">
                <div className="grid items-start gap-4 sm:grid-cols-[1.3fr_1fr_1fr_auto]">
                  <Field id={`serial-${u.key}`} label={`Serial Number ${units.length > 1 ? index + 1 : ""}`.trim()} required error={error}>
                    <div className="relative">
                      <input
                        id={`serial-${u.key}`}
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={40}
                        placeholder="e.g. OLI1H5L2512000123"
                        value={u.serial}
                        onChange={(e) => setUnit(u.key, { serial: e.target.value.replace(/\s+/g, "").toUpperCase(), status: "idle", product: undefined, message: undefined })}
                        onBlur={(e) => u.status === "idle" && checkSerial(u.key, e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); checkSerial(u.key, u.serial); } }}
                        className={cn(inputClass, "pr-10 font-mono uppercase", border(error))}
                      />
                      <span className="absolute inset-y-0 right-3 flex items-center">
                        {u.status === "checking" && <Loader2 size={18} className="animate-spin text-slate-400" />}
                        {u.status === "valid" && <CheckCircle2 size={18} className="text-emerald-600" />}
                      </span>
                    </div>
                  </Field>
                  <Field id={`type-${u.key}`} label="Product Type">
                    <input id={`type-${u.key}`} readOnly tabIndex={-1} value={u.product?.productType ?? ""} placeholder="—" className={cn(inputClass, "border-slate-200 bg-slate-50")} />
                  </Field>
                  <Field id={`model-${u.key}`} label="Model Number">
                    <input id={`model-${u.key}`} readOnly tabIndex={-1} value={u.product?.model ?? ""} placeholder="—" title={u.product?.productName} className={cn(inputClass, "border-slate-200 bg-slate-50 font-mono")} />
                  </Field>
                  {units.length > 1 && (
                    <button type="button" onClick={() => setUnits((rows) => rows.filter((r) => r.key !== u.key))} className="mt-7 flex size-11 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Remove serial number ${index + 1}`}>
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
                {u.product && <p className="mt-2 text-xs text-emerald-700">{u.product.productName}</p>}
              </div>
            );
          })}
          {units.length < MAX_UNITS && (
            <button type="button" onClick={() => setUnits((rows) => [...rows, { key: nextKey.current++, serial: "", status: "idle", photo: null }])} className="inline-flex items-center gap-2 rounded-full border border-brand-300 bg-brand-50 px-5 py-2.5 text-sm font-bold text-[#A8450A] hover:bg-brand-100">
              <Plus size={16} /> Add Serial Number
            </button>
          )}
        </section>
      )}

      {step === 3 && (
        <section className="space-y-6">
          <div className="grid gap-x-5 gap-y-5 sm:grid-cols-3">
            <Field id="date" label="Installation Date" required error={errors.date} hint={`Within the last ${WINDOW_DAYS} days`}>
              <input id="date" type="date" min={earliest} max={today} value={installation.date} onChange={(e) => setInstallation({ ...installation, date: e.target.value })} className={cn(inputClass, border(errors.date))} />
            </Field>
            <Field id="installer" label="Installed By (EPC Contractor)" required error={errors.installer}>
              <input id="installer" placeholder="Company / installer name" value={installation.installer} onChange={(e) => setInstallation({ ...installation, installer: e.target.value })} className={cn(inputClass, border(errors.installer))} />
            </Field>
            <Field id="contact" label="Installer Contact" required error={errors.contact}>
              <input id="contact" type="tel" inputMode="numeric" maxLength={12} placeholder="Mobile number" value={installation.contact} onChange={(e) => setInstallation({ ...installation, contact: e.target.value.replace(/\D/g, "").slice(0, 12) })} className={cn(inputClass, border(errors.contact))} />
            </Field>
          </div>
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#e6e6e6] pb-3">
              <h3 className="text-base font-semibold text-black">Installer Address</h3>
              <button type="button" onClick={() => setInstallerAddress({ ...customerAddress })} className="text-xs font-semibold text-[#A8450A] hover:underline">
                Same as install address
              </button>
            </div>
            <AddressFields prefix="installer" value={installerAddress} onChange={setInstallerAddress} errors={errors} addressLabel="Address" />
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="space-y-6">
          <div>
            <h3 className="mb-3 text-base font-semibold text-black">Installation Image <span className="text-brand-600">*</span></h3>
            <PhotoPicker id="installationPhoto" label="Photo of the installed system" file={installationPhoto} onChange={setInstallationPhoto} error={errors.installationPhoto} />
          </div>
          <div>
            <h3 className="mb-3 text-base font-semibold text-black">Serial Number Image <span className="text-brand-600">*</span></h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {units.map((u) => (
                <PhotoPicker key={u.key} id={`photo-${u.key}`} label={`Label of ${u.serial || "serial number"}`} file={u.photo} onChange={(f) => setUnit(u.key, { photo: f })} error={errors[`photo.${u.key}`]} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">The serial number on the label must be readable. Photos are resized before upload.</p>
          </div>
        </section>
      )}

      {formError && (
        <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{formError}</p>
      )}

      <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-6">
        {step > 1 ? (
          <button type="button" onClick={() => go(step - 1)} className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-6 text-sm font-bold text-slate-800 hover:bg-slate-50">
            <ArrowLeft size={16} /> Back
          </button>
        ) : <span />}
        <button type="submit" disabled={submitting} className="inline-flex h-11 items-center gap-2 rounded-full bg-[#161E2C] px-7 text-sm font-bold text-white shadow-sm transition hover:bg-[#D45C0A] disabled:opacity-60">
          {submitting ? <><Loader2 size={16} className="animate-spin" /> Submitting…</> : step < 4 ? <>Next <ArrowRight size={16} /></> : <>Submit Registration <Check size={16} /></>}
        </button>
      </div>
    </form>
  );
}
