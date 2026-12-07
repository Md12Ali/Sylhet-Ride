import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms & Conditions — Sylhet Ride" };

export default function Page() {
  return <LegalPage doc="terms" />;
}
