"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CustomerAccount } from "@/components/CustomerAccount";

function Inner() {
  const p = useSearchParams();
  return <CustomerAccount initialTab={p.get("tab")} prefillRef={p.get("ref")} />;
}

export default function AccountPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
