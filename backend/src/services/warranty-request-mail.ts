import { createTransporter } from "./mail.service.js";

/** Emails for the warranty registration flow. Sending never blocks or fails the request itself. */

const esc = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function frame(heading: string, body: string) {
  return `
  <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:620px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#fff;color:#0f172a">
    <div style="border-bottom:2px solid #f99f1e;padding-bottom:12px;margin-bottom:20px">
      <h2 style="color:#f99f1e;margin:0;font-size:20px;font-weight:800">OLITEC</h2>
      <p style="color:#64748b;font-size:13px;margin:4px 0 0">${esc(heading)}</p>
    </div>
    ${body}
    <p style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center">Olitec Solar · olitec.in</p>
  </div>`;
}

function rows(pairs: [string, unknown][]) {
  return `<table style="width:100%;font-size:13px;border-collapse:collapse;margin-bottom:16px">${pairs
    .map(([k, v]) => `<tr><td style="padding:5px 0;font-weight:600;color:#475569;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:5px 0">${esc(v)}</td></tr>`)
    .join("")}</table>`;
}

function itemsTable(items: { serial: string; model: string; type?: string | null; warrantyNumber?: string | null; validUntil?: string | null }[]) {
  const withWarranty = items.some((i) => i.warrantyNumber);
  return `<table style="width:100%;font-size:13px;border-collapse:collapse;margin-bottom:16px">
    <tr style="background:#f8fafc;text-align:left"><th style="padding:6px">Serial number</th><th style="padding:6px">Model</th><th style="padding:6px">Type</th>${
      withWarranty ? '<th style="padding:6px">Warranty no.</th><th style="padding:6px">Valid until</th>' : ""
    }</tr>
    ${items
      .map(
        (i) => `<tr style="border-top:1px solid #f1f5f9"><td style="padding:6px">${esc(i.serial)}</td><td style="padding:6px">${esc(i.model)}</td><td style="padding:6px">${esc(i.type)}</td>${
          withWarranty ? `<td style="padding:6px;font-weight:700">${esc(i.warrantyNumber)}</td><td style="padding:6px">${esc(i.validUntil)}</td>` : ""
        }</tr>`,
      )
      .join("")}
  </table>`;
}

export interface RequestMailData {
  requestNumber: string;
  customerName: string;
  email: string;
  mobile: string;
  address: string;
  installationDate: string;
  installerName: string;
  installerContact: string;
  items: { serial: string; model: string; type?: string | null; warrantyNumber?: string | null; validUntil?: string | null }[];
  remark?: string | null;
}

async function send(to: string | undefined, subject: string, html: string) {
  try {
    const { transporter, smtp } = await createTransporter();
    if (!smtp.is_enabled) return;
    const recipient = to || smtp.admin_email;
    if (!recipient) return;
    await transporter.sendMail({ from: `"${smtp.from_name}" <${smtp.from_email}>`, to: recipient, subject, html });
  } catch (error) {
    console.error("Warranty email failed:", error instanceof Error ? error.message : error);
  }
}

export const warrantyRequestMail = {
  /** To the admin: a new registration to review. */
  submittedToAdmin(d: RequestMailData) {
    return send(
      undefined,
      `[Warranty registration] ${d.requestNumber} - ${d.customerName} (${d.items.length} unit${d.items.length > 1 ? "s" : ""})`,
      frame(
        "New warranty registration to review",
        rows([
          ["Registration no.", d.requestNumber],
          ["Customer", d.customerName],
          ["Mobile", d.mobile],
          ["Email", d.email],
          ["Install address", d.address],
          ["Installation date", d.installationDate],
          ["Installed by", `${d.installerName} (${d.installerContact})`],
        ]) +
          itemsTable(d.items) +
          `<p style="font-size:13px;color:#475569">Open Admin → Warranty Registrations to check the photos and confirm the warranty.</p>`,
      ),
    );
  },

  /** To the customer: registration received, under review. */
  submittedToCustomer(d: RequestMailData) {
    return send(
      d.email,
      `Olitec warranty registration received - ${d.requestNumber}`,
      frame(
        "Warranty registration received",
        `<p style="font-size:14px">Dear ${esc(d.customerName)},</p>
         <p style="font-size:14px">Thank you for registering your Olitec product${d.items.length > 1 ? "s" : ""}. Our team will check the details and confirm your warranty shortly.</p>` +
          rows([["Registration no.", d.requestNumber], ["Installation date", d.installationDate]]) +
          itemsTable(d.items),
      ),
    );
  },

  approved(d: RequestMailData) {
    return send(
      d.email,
      `Your Olitec warranty is active - ${d.requestNumber}`,
      frame(
        "Warranty confirmed",
        `<p style="font-size:14px">Dear ${esc(d.customerName)},</p>
         <p style="font-size:14px">Your warranty registration <strong>${esc(d.requestNumber)}</strong> has been confirmed. Your warranty details:</p>` +
          itemsTable(d.items) +
          `<p style="font-size:13px;color:#475569">You can check your warranty at any time on olitec.in → Warranty Status, with the serial number.</p>`,
      ),
    );
  },

  rejected(d: RequestMailData) {
    return send(
      d.email,
      `Olitec warranty registration ${d.requestNumber} needs attention`,
      frame(
        "Warranty registration not confirmed",
        `<p style="font-size:14px">Dear ${esc(d.customerName)},</p>
         <p style="font-size:14px">We could not confirm warranty registration <strong>${esc(d.requestNumber)}</strong>.</p>
         ${d.remark ? `<p style="font-size:14px;background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:10px 14px"><strong>Reason:</strong> ${esc(d.remark)}</p>` : ""}
         <p style="font-size:14px">Please correct the details and register again on olitec.in, or contact Olitec support.</p>` +
          itemsTable(d.items),
      ),
    );
  },
};
