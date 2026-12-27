"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { keepLists, restoreLists } from "./kept-lists";
import { checkLogin, followStores, makeQueryClient } from "./queries";

export function ApiProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  useEffect(() => {
    restoreLists(client);
    const stops = [followStores(client), keepLists(client)];
    checkLogin();
    return () => stops.forEach((stop) => stop());
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
