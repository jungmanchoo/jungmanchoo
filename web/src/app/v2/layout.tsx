import type { ReactNode } from "react";
import { V2Shell } from "@/features/v2/shell";

export default function Layout({ children }: { children: ReactNode }) {
  return <V2Shell>{children}</V2Shell>;
}
