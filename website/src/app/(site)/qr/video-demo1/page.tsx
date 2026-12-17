import type { Metadata } from "next";
import { QrVideoPage } from "@/components/customer-care/QrVideoPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "How to Register Your Olitec Warranty | Video",
  description: "Watch how to register the warranty of your Olitec hybrid inverter or battery online.",
  alternates: { canonical: "/qr/video-demo1" },
};

export default function VideoDemoPage() {
  return (
    <QrVideoPage
      code="video-demo1"
      title="How to register your warranty"
      lead="Watch the step-by-step demo of the online warranty registration, then register your Olitec product."
    />
  );
}
