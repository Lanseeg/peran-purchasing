"use client";
import {createContext} from "react";

export const WorkspaceEnabled = createContext(false);
export function WorkspaceGate({enabled, children}:{enabled:boolean; children:React.ReactNode}){
  return <WorkspaceEnabled.Provider value={enabled}>{children}</WorkspaceEnabled.Provider>;
}
