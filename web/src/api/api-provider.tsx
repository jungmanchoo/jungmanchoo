"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { followStores, makeQueryClient } from "./queries";

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  useEffect(() => followStores(client), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
