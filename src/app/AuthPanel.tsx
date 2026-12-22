"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import type { SupplierInput } from "../db/create-supplier";
import type { Filter, Edit } from "../db/supplier-directory";
import type { ItemChange, ItemFilter } from "../db/items";
import type { SegmentChange } from "../db/segments";
import type { Overview } from "../db/workspace";
import { PersonalPanel, type Change, type Personal } from "./Personal";

type Membership = Personal & { id: string; name: string; role: "admin" | "buyer" | "viewer" };
type Account = { id: string; email: string; organizations: Membership[] };

export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  const [chosen, choose] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, report] = useState("");
  const [saved, markSaved] = useState(false);
  const [workspace, setWorkspace] = useState<Overview | null>(null);
  const currentItems = useRef<ItemFilter | undefined>(undefined);
  const currentFilter = useRef<Filter | undefined>(undefined);
  const target = useRef<{user:string; org:string} | null>(null);
  function leave() { currentItems.current = undefined; currentFilter.current = undefined; target.current = null; setWorkspace(null); }
  const running = useRef(false);
  const lastCheck = useRef(0);
  const selected = account?.organizations.find(o => o.id === chosen) ?? account?.organizations[0];

  async function request(action: "login" | "check" | "logout" | "personal" | "workspace" | "createSupplier" | "editSupplier" | "segment" | "item", fields?: FormData, change?: Change | SupplierInput | Edit | SegmentChange | ItemChange, filter?:Filter, itemFilter?:ItemFilter) {
    if (running.current || process.env.NODE_ENV !== "development") return "supplierRetry";
    if (action === "workspace" && selected && account)
      target.current = {user:account.id,org:selected.id};
    const scope = target.current;
    if (action === "check" && scope) action = "workspace";
    running.current = true;
    lastCheck.current = Date.now();
    setBusy(true);
    report("");
    markSaved(false);
    try {
      const response = await fetch("/api/account", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, change, itemFilter:itemFilter ?? currentItems.current, filter:filter ?? currentFilter.current, organization:scope?.org ?? selected?.id, expectedUser:scope?.user ?? account?.id, email: fields?.get("email"), password: fields?.get("password") }),
        signal: AbortSignal.timeout(action === "check" ? 10000 : 20000),
      });
      const result = await response.json();
      if ((action === "segment" || action === "item") && [400,409].includes(response.status)) return result.issue;
      if (action === "editSupplier" && [409,400].includes(response.status))
        return response.status === 409 ? "supplierConflict" : "invalidSupplier";
      if (action === "createSupplier" && !response.ok && [409,400].includes(response.status))
        return result.issue === "duplicateSupplier" ? "duplicateSupplier" : "invalidSupplier";
      if (action === "logout" && !response.ok) return report("logoutError");
      if (action === "personal" && result.issue === "noRecord") return report("noRecord");
      if (action === "personal" && response.ok) markSaved(true);
      if ((action === "item" || action === "segment" || action === "workspace" || action === "createSupplier" || action === "editSupplier") && scope && target.current === scope &&
          result.workspace?.id === scope.org && result.account?.id === scope.user) {
        currentItems.current = result.workspace.item.filter;
        currentFilter.current = result.workspace.supplier.filter;
        setWorkspace(result.workspace);
      } else if (action !== "personal" || !result.account?.organizations?.some((o: Membership) => o.id === scope?.org)) {
        leave();
      }
      setAccount(result.account ?? null);
      if (!result.account || action === "login") choose("");
      if (result.issue || !response.ok) {
        report(result.issue || "authUnverified");
        return "supplierRetry";
      }
    } catch {
      if (action !== "logout") { leave(); setAccount(null); }
      report(action === "logout" ? "logoutError" : action === "check" || action === "login" ? "authNetwork" : "authUnverified");
      return "supplierRetry";
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    function restore() {
      if (Date.now() - lastCheck.current > 60000) void request("check");
    }
    void request("check");
    window.addEventListener("focus", restore);
    return () => window.removeEventListener("focus", restore);
  }, []);

  return { account, selected, workspace, leave, choose: (id:string) => { leave(); markSaved(false); report(""); choose(id); }, request, issue, busy, saved };
}

export function AuthPanel({ session }: {session: ReturnType<typeof useAccount>}) {
  const { t } = useTranslation();
  const {account, selected, choose, request, issue, busy} = session;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const password = form.elements.namedItem("password");
    if (password instanceof HTMLInputElement) password.value = "";
    void request("login", fields);
  }
  return (
    <div className="auth-panel">
      {account ? <>
        <strong role="status">{account.email}</strong>
        {selected ? <>
          <label>{t("organization")}
            <select value={selected.id} disabled={busy} onChange={e => choose(e.target.value)}>
              {account.organizations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
          <strong className="account-role">{t("role_" + selected.role)}</strong>
          <PersonalPanel key={JSON.stringify([account.id,selected.id,selected.preferences])}
            personal={selected} busy={busy} save={change => request("personal",undefined,change)} />
          {session.saved && <small role="status">{t("savedPersonal")}</small>}
        </> : !issue && <p>{t("noOrganization")}</p>}
        <button type="button" value="check" disabled={busy} onClick={() => request("check")}>{t("recheck")}</button>
        <button type="button" value="logout" className="primary" disabled={busy} onClick={() => request("logout")}>{t("logout")}</button>
      </> : <form method="post" onSubmit={submit}>
        <label>{t("authEmail")}
          <input type="email" name="email" autoComplete="username" required disabled={busy} />
        </label>
        <label>{t("authPassword")}
          <input type="password" name="password" autoComplete="current-password" required disabled={busy} />
        </label>
        <button type="submit" className="primary" disabled={busy}>{t("sign")}</button>
      </form>}
      {busy && <small role="status">{t("authWait")}</small>}
      {issue && <small role="alert">{t(issue)}</small>}
      <small>{t("authScope")}</small>
    </div>
  );
}
