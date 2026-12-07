"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { RideTracker } from "@/components/RideTracker";

function Inner() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  return <RideTracker id={id} paymentResult={params.get("payment")} />;
}

export default function RidePage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
