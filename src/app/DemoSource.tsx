"use client";
import { createContext, useContext, type ReactNode } from "react";
import { demo, type Data } from "./spend";

const Source = createContext(demo);
export const useDemoSource = () => useContext(Source);
export function DatabaseDemo({ rows, children }: { rows: Data; children: ReactNode }) {
  return <Source.Provider value={rows}>{children}</Source.Provider>;
}
