import { Suspense } from "react";
import { MePage } from "@/features/v2/me-page";

export default function Page() {
  return <Suspense><MePage /></Suspense>;
}
