import type { Metadata } from "next";
import { DriverApp } from "@/components/DriverApp";

export const metadata: Metadata = { title: "Driver — Sylhet Ride" };

export default function DriverPage() {
  return <DriverApp />;
}
