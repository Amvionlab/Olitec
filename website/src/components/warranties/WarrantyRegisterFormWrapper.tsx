"use client";

import { useSearchParams } from "next/navigation";
import { WarrantyRegistrationForm } from "./WarrantyRegistrationForm";

/** /qr/warranty?serial=… (QR codes in the serial-number report) starts the form with that serial filled in. */
export function WarrantyRegisterFormWrapper() {
  const serial = useSearchParams().get("serial") ?? "";
  return <WarrantyRegistrationForm defaultSerial={serial.trim().toUpperCase().replace(/\s+/g, "").slice(0, 40)} />;
}
