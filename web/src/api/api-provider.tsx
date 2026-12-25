"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { checkLogin, followStores, makeQueryClient } from "./queries";

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  useEffect(() => {
    const stop = followStores(client);
    checkLogin();
    return stop;
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
