import type { FastifyRequest, FastifyReply } from "fastify";
import {
  createInquiry,
  listInquiries,
  getInquiryById,
  updateInquiry,
  deleteInquiry,
  assignEngineer,
  getInquiryStats,
  type InquiryKind,
} from "../services/inquiry.service.js";
import { getSmtpSettings, updateSmtpSettings, sendTestEmail } from "../services/mail.service.js";
import { ok, fail } from "../utils/api-response.js";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { decodeUpload, removeUpload, storeUpload, uploadsDir, type UploadBody } from "../utils/uploads.js";
import { BusinessRuleError } from "../utils/errors.js";

/** Attachment rules per enquiry kind: careers take a résumé, service requests a photo. */
const ATTACHMENT_RULES: Partial<Record<InquiryKind, { label: string; types: string[]; maxBytes: number }>> = {
  career: {
    label: "Resume",
    types: [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    maxBytes: 5 * 1024 * 1024,
  },
  service: { label: "Photo", types: ["image/jpeg", "image/png"], maxBytes: 10 * 1024 * 1024 },
};

export const inquiryController = {
  // Public endpoint for submitting any website form
  async submit(request: FastifyRequest, reply: FastifyReply) {
    try {
      const body = request.body as any;
      if (!body) {
        return reply.status(400).send(fail("MISSING_BODY", "Request body is required"));
      }

      const { kind, name, email, mobile, city, details } = body;
      const file = body.file as UploadBody | undefined;

      if (!kind || !name || !email || !mobile) {
        return reply.status(400).send(fail("VALIDATION_ERROR", "Kind, name, email and mobile are required"));
      }

      const validKinds: InquiryKind[] = ["service", "career", "partner", "consultation"];
      if (!validKinds.includes(kind)) {
        return reply.status(400).send(fail("INVALID_KIND", `Kind must be one of: ${validKinds.join(", ")}`));
      }

      // Optional attachment: checked by its bytes, stored privately under uploads/enquiries/.
      let storedKey: string | undefined;
      const storedDetails: Record<string, any> = { ...(details || {}) };
      if (file) {
        const rule = ATTACHMENT_RULES[kind as InquiryKind];
        if (!rule) {
          return reply.status(400).send(fail("FILE_NOT_ALLOWED", "This form does not accept attachments."));
        }
        if (!file.fileName || !file.dataBase64 || !rule.types.includes(file.contentType)) {
          return reply.status(400).send(fail("INVALID_FILE", `${rule.label}: this file type is not accepted.`));
        }
        const upload = decodeUpload(file, rule.label, rule.maxBytes);
        storedKey = await storeUpload("enquiries", upload);
        storedDetails.attachmentName = upload.originalFileName;
      }

      let result;
      try {
        result = await createInquiry({
          kind,
          name: String(name),
          email: String(email),
          mobile: String(mobile),
          city: city ? String(city) : undefined,
          details: storedDetails,
          fileUrl: storedKey,
        });
      } catch (dbError) {
        if (storedKey) await removeUpload(storedKey);
        throw dbError;
      }

      return reply.status(201).send(ok(result));
    } catch (error: any) {
      if (error instanceof BusinessRuleError) {
        return reply.status(400).send(fail("INVALID_FILE", error.message));
      }
      request.log.error(error);
      return reply.status(500).send(fail("SUBMIT_FAILED", error.message || "Failed to submit inquiry"));
    }
  },

  // Admin: List all inquiries with filters & search
  async list(request: FastifyRequest, reply: FastifyReply) {
    try {
      const query = request.query as any;
      const result = await listInquiries({
        kind: query.kind,
        status: query.status,
        search: query.search,
        page: query.page ? Number(query.page) : 1,
        limit: query.limit ? Number(query.limit) : 20,
      });
      return ok(result);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("LIST_FAILED", error.message || "Failed to retrieve inquiries"));
    }
  },

  // Admin: Get single inquiry
  async getOne(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };
      const inquiry = await getInquiryById(Number(id));
      if (!inquiry) {
        return reply.status(404).send(fail("NOT_FOUND", "Inquiry not found"));
      }
      return ok(inquiry);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("FETCH_FAILED", error.message || "Failed to fetch inquiry"));
    }
  },

  // Admin: Download the file attached to an enquiry (résumé or photo). Files are never served publicly.
  async downloadFile(request: FastifyRequest, reply: FastifyReply) {
    const { id } = request.params as { id: string };
    const inquiry = await getInquiryById(Number(id));
    const key = inquiry?.file_url;
    if (!inquiry || !key || !key.startsWith("enquiries/")) {
      return reply.status(404).send(fail("NOT_FOUND", "No attachment for this enquiry"));
    }
    const filePath = path.resolve(uploadsDir, key);
    if (!filePath.startsWith(`${uploadsDir}${path.sep}`)) {
      return reply.status(404).send(fail("NOT_FOUND", "No attachment for this enquiry"));
    }
    try {
      if (!(await stat(filePath)).isFile()) throw new Error("missing");
    } catch {
      return reply.status(404).send(fail("NOT_FOUND", "The attached file is no longer available"));
    }
    const ext = path.extname(filePath).slice(1).toLowerCase();
    const types: Record<string, string> = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      jpg: "image/jpeg",
      png: "image/png",
    };
    const original = String(inquiry.details?.attachmentName || `${inquiry.reference_no}.${ext}`).replace(/[^\w.\- ]/g, "_");
    reply.header("content-type", types[ext] ?? "application/octet-stream");
    reply.header("content-disposition", `attachment; filename="${original}"`);
    reply.header("cache-control", "private, no-store");
    return reply.send(createReadStream(filePath));
  },

  // Admin: Update inquiry status and notes
  async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };
      const { status, adminNotes } = request.body as any;

      const updated = await updateInquiry(Number(id), {
        status,
        adminNotes,
      });

      if (!updated) {
        return reply.status(404).send(fail("NOT_FOUND", "Inquiry not found"));
      }

      return ok(updated);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("UPDATE_FAILED", error.message || "Failed to update inquiry"));
    }
  },
// Admin: Assign engineer to service request
async assignEngineer(request: FastifyRequest, reply: FastifyReply) {
  try {
    const { id } = request.params as { id: string };
    const { engineerName, engineerContact } = request.body as {
      engineerName?: string;
      engineerContact?: string;
    };

    const inquiryId = Number(id);

    if (!Number.isInteger(inquiryId) || inquiryId <= 0) {
      return reply.status(400).send(
        fail("INVALID_ID", "Invalid service request ID")
      );
    }

    if (!engineerName?.trim() || !engineerContact?.trim()) {
      return reply.status(400).send(
        fail("VALIDATION_ERROR", "Engineer name and contact are required")
      );
    }

    const contact = engineerContact.replace(/\D/g, "");

    if (contact.length < 10 || contact.length > 15) {
      return reply.status(400).send(
        fail("INVALID_CONTACT", "Enter a valid engineer contact number")
      );
    }

    const updated = await assignEngineer(
      inquiryId,
      engineerName,
      contact
    );

    if (!updated) {
      return reply.status(404).send(
        fail("NOT_FOUND", "Service request not found")
      );
    }

    return ok(updated);
  } catch (error: any) {
    request.log.error(error);
    return reply.status(500).send(
      fail("ASSIGN_FAILED", error.message || "Failed to assign engineer")
    );
  }
},
  // Admin: Delete inquiry
  async remove(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };
      const deleted = await deleteInquiry(Number(id));
      if (!deleted) {
        return reply.status(404).send(fail("NOT_FOUND", "Inquiry not found"));
      }
      return ok({ deleted: true });
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("DELETE_FAILED", error.message || "Failed to delete inquiry"));
    }
  },

  // Admin: Get summary counts
  async stats(request: FastifyRequest, reply: FastifyReply) {
    try {
      const stats = await getInquiryStats();
      return ok(stats);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("STATS_FAILED", error.message || "Failed to fetch stats"));
    }
  },

  // Admin: Get SMTP configuration
  async getSmtp(request: FastifyRequest, reply: FastifyReply) {
    try {
      const smtp = await getSmtpSettings();
      // Mask password for safety
      return ok({
        ...smtp,
        hasPassword: Boolean(smtp.password),
        password: smtp.password ? "••••••••" : "",
      });
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("FETCH_SMTP_FAILED", error.message || "Failed to get SMTP settings"));
    }
  },

  // Admin: Update SMTP configuration
  async updateSmtp(request: FastifyRequest, reply: FastifyReply) {
    try {
      const body = request.body as any;
      const updated = await updateSmtpSettings(body);
      return ok({
        ...updated,
        hasPassword: Boolean(updated.password),
        password: updated.password ? "••••••••" : "",
      });
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("UPDATE_SMTP_FAILED", error.message || "Failed to update SMTP settings"));
    }
  },

  // Admin: Send test email
  async testSmtp(request: FastifyRequest, reply: FastifyReply) {
    try {
      const body = (request.body as any) || {};
      const result = await sendTestEmail(body.targetEmail);
      if (!result.success) {
        return reply.status(400).send(fail("SMTP_TEST_FAILED", result.message));
      }
      return ok(result);
    } catch (error: any) {
      request.log.error(error);
      return reply.status(500).send(fail("TEST_FAILED", error.message || "Error testing SMTP"));
    }
  },
};
