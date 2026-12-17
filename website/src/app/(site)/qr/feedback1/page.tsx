import type { Metadata } from "next";
import { QrVideoPage } from "@/components/customer-care/QrVideoPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Olitec Customer Feedback | Video",
  description: "Hear from Olitec customers about their hybrid inverter and battery systems.",
  alternates: { canonical: "/qr/feedback1" },
};

export default function FeedbackVideoPage() {
  return (
    <QrVideoPage
      code="feedback1"
      title="Customer feedback"
      lead="Hear what Olitec customers say about their solar hybrid inverter and battery systems."
    />
  );
}
