import {headers} from "next/headers";
import {mode} from "../db/workspace-access";
import {WorkspaceGate} from "./WorkspaceEnabled";
import "@fontsource-variable/roboto-condensed";
import "@fontsource-variable/manrope";
import "./style.scss";
import "./desktop.scss";
export const metadata = {
  title: "Peran Purchasing",
  description: "Espace de démonstration achats • Purchasing workspace",
};
export default async function Root({ children }: { children: React.ReactNode }) {
  const enabled=!!mode(process.env,(await headers()).get("host"));
  return (
    <html lang="fr">
      <body><WorkspaceGate enabled={enabled}>{children}</WorkspaceGate></body>
    </html>
  );
}
