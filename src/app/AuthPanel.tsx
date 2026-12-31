"use client";
import {FamilyTabs} from "./FamilyTabs";
import dynamic from "next/dynamic";
const DirectoryChart=dynamic(()=>import("./DirectoryChart"),{ssr:false});
import {Building2,SlidersHorizontal,Coins,ShieldCheck,CircleCheck} from "lucide-react";
import {ResetData} from "./ResetData";
import {Loading} from "./Loading";
import {Administration} from "./Administration";
import { WorkspaceEnabled } from "./WorkspaceEnabled";
import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import type { SupplierInput } from "../db/create-supplier";
import type { Filter, Bulk, Edit } from "../db/supplier-directory";
import type { ItemChange, ItemFilter } from "../db/items";
import type { SegmentChange } from "../db/segments";
import type { Overview } from "../db/workspace";
import { PersonalPanel, type Change, type Personal } from "./Personal";

type Membership = Personal & { id: string; name: string; role: "admin" | "buyer" | "viewer" };
type Account = { id: string; email: string; organizations: Membership[] };

export function useAccount() {
  const enabled=useContext(WorkspaceEnabled);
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
  const [unavailable, warn] = useState(false);
  const selected = account?.organizations.find(o => o.id === chosen) ?? account?.organizations[0];

  async function request(action: "login" | "check" | "logout" | "personal" | "workspace" | "createSupplier" | "editSupplier" | "segment" | "item", fields?: FormData, change?: Change | SupplierInput | Edit | Bulk | SegmentChange | ItemChange, filter?:Filter, itemFilter?:ItemFilter, nextOrg?:string) {
    if (running.current || !enabled) return "supplierRetry";
    const switching = !!nextOrg && selected?.id !== nextOrg;
    let scope = action==="workspace" && selected && account
      ? {user:account.id,org:nextOrg ?? selected.id} : target.current;
    running.current = true;
    setBusy(true);
    report("");
    markSaved(false);
    try {
      let response = await fetch("/api/account", {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, change, itemFilter:switching ? undefined : itemFilter ?? currentItems.current, filter:switching ? undefined : filter ?? currentFilter.current, organization:scope?.org ?? selected?.id, expectedUser:scope?.user ?? account?.id, email: fields?.get("email"), password: fields?.get("password") }),
        signal: AbortSignal.timeout(action === "check" ? 10000 : 20000),
      });
      let result = await response.json();
      // Restore only a membership returned for this authenticated user.
      if ((action==="check" || action==="login") && response.ok && result.account?.organizations.length) {
        const owner: Account = result.account;
        let preferred = "";
        try { preferred = localStorage.getItem("pp.org."+owner.id) ?? ""; } catch {}
        const org = owner.organizations.find(o=>o.id===preferred) ?? owner.organizations[0];
        scope = {user:owner.id,org:org.id};
        action = "workspace";
        response = await fetch("/api/account", {
          method:"POST", cache:"no-store", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({action,organization:org.id,expectedUser:owner.id}),
          signal:AbortSignal.timeout(20000)
        });
        result = await response.json();
      }
      if (response.status>=500 && action==="workspace" && workspace && account &&
          (!result.account || result.account.id===account.id)) {
        warn(true);
        report(result.issue || "orgUnavailable");
        return "supplierRetry";
      }
      if (response.ok && (action==="logout" || action==="check")) warn(false);
      if (response.status>=500) warn(true);
      if ((action === "segment" || action === "item") && [400,409].includes(response.status)) return result.issue;
      if (action === "editSupplier" && [409,400].includes(response.status))
        return response.status === 409 ? "supplierConflict" : "invalidSupplier";
      if (action === "createSupplier" && !response.ok && [409,400].includes(response.status))
        return result.issue === "duplicateSupplier" ? "duplicateSupplier" : "invalidSupplier";
      if (action === "logout" && !response.ok) {
        report("logoutError");
        return "logoutError";
      }
      if (action === "personal" && result.issue === "noRecord") {report("noRecord");return "noRecord";}
      if (action === "personal" && response.ok) markSaved(true);
      if ((action === "item" || action === "segment" || action === "workspace" || action === "createSupplier" || action === "editSupplier") && scope &&
          result.workspace?.id === scope.org && result.account?.id === scope.user) {
        target.current = scope;
        choose(scope.org);
        warn(false);
        try { localStorage.setItem("pp.org."+scope.user,scope.org); } catch {}
        currentItems.current = result.workspace.item.filter;
        currentFilter.current = result.workspace.supplier.filter;
        setWorkspace(result.workspace);
      } else if (action !== "personal" || !result.account?.organizations?.some((o: Membership) => o.id === scope?.org)) {
        leave();
      }
      setAccount(result.account ?? null);
      if (!result.account) choose("");
      if (result.issue || !response.ok) {
        report(result.issue || "authUnverified");
        return "supplierRetry";
      }
    } catch {
      warn(true);
      if (action === "workspace" && workspace) { report("orgUnavailable"); return "supplierRetry"; }
      if (action !== "logout") { leave(); setAccount(null); }
      report(action === "logout" ? "logoutError" : action === "check" || action === "login" ? "authNetwork" : "authUnverified");
      return "supplierRetry";
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!enabled) return;
    void request("check");
    const offline = () => warn(true);
    window.addEventListener("offline",offline);
    return () => window.removeEventListener("offline",offline);
  }, []);

  return { enabled, account, selected, workspace, leave, unavailable, warn, switchOrg: (id:string) => request("workspace",undefined,undefined,undefined,undefined,id), request, issue, busy, saved };
}

export function AuthLoader(){
  const {t}=useTranslation();
  return <Loading compact label={t("authWait")}/>;
}

export function AuthPanel({session,children,arrange}:{arrange?:React.ReactNode;session:ReturnType<typeof useAccount>;children?:React.ReactNode}) {
  const { t } = useTranslation();
  const {account, selected, request, issue, busy} = session;
  const [tab,selectTab]=useState("personalSettings");
  const [handover,setHandover]=useState("");
  const [access,expand]=useState(false);
  const admin=selected?.role==="admin"&&selected.id!=="dd08d32b-78fb-4666-a68d-5b63a633c701";
  const confirmation=session.saved && <small className="settings-saved" role="status">
    <CircleCheck size={17} strokeWidth={2.5} aria-hidden="true"/>{t("savedPersonal")}
  </small>;
  const tabs=[
    ["personalSettings",SlidersHorizontal,"personalSettings","navPersonal"],
    ["teamTitle",Building2,"teamTitle","navCompanies"],
    ["moneyTab",Coins,"moneyTab","navMoney"],
    ["dataSecurity",ShieldCheck,"dataSecurity","navSecurity"]
  ] as const;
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
        {selected ? <div className="pp-settings">
          <div className="pp-profile" role="button" tabIndex={0} aria-expanded={access} onClick={()=>expand(!access)} onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();expand(!access);}}}>
          <h3>{t("teamYou")}</h3>
          <strong role="status">{account.email}</strong>
          <small>{t("activeOrgs")} · {account.organizations.length}</small>
          <strong>{selected.name}</strong>
          <strong className="account-role">{t("role_" + selected.role)}</strong>
          </div>
          {access&&<DirectoryChart root={{name:account.email??t("teamYou"),children:account.organizations.map(o=>({name:o.name,children:[{name:t("role_"+o.role)}]}))}}/>}
          <FamilyTabs tabs={tabs.map(([key,Icon,label,help])=>[key,label,Icon,help] as const)} title="deskSettings" active={tab} locked={busy} choose={key=>{setHandover("");selectTab(key);}}>
          {tab==="teamTitle" && (admin?
            <div className="pp-admin"><Administration handover={handover===selected.id} key={account.id+selected.id} actor={account.id} organization={selected.id} busy={busy}
              refresh={id=>session.switchOrg(id??selected.id)}/></div>:
            <div className="pp-preferences">{account.organizations.map(o=><strong key={o.id}>{o.name} · {t("role_"+o.role)}</strong>)}</div>)}
          <div hidden={tab!=="personalSettings"}><div className="pp-preferences">
            {arrange}
            <PersonalPanel key={JSON.stringify([account.id,selected.id,selected.preferences])}
              personal={selected} busy={busy} save={change => request("personal",undefined,change)} />
            {confirmation}
          </div></div>
          {tab==="moneyTab" && <div className="pp-preferences">
            <PersonalPanel money key={JSON.stringify([account.id,selected.id,selected.preferences])}
              personal={selected} busy={busy} save={change => request("personal",undefined,change)} />
            {confirmation}
            {children||<small>{t("openWorkspace")}</small>}
          </div>}
          {tab==="dataSecurity" && <ResetData key={account.id+selected.id} actor={account.id} email={account.email??""}
            org={selected} admin={admin} busy={busy} manage={async id=>{
              if(id!==selected.id&&await session.switchOrg(id))return;
              setHandover(id);
              selectTab("teamTitle");
            }}/>}
          </FamilyTabs>
        </div> : <><strong>{account.email}</strong>{!issue && <p>{t("noOrganization")}</p>}<ResetData actor={account.id} email={account.email??""} busy={busy}/></>}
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
      {busy && <AuthLoader/>}
      {issue && <small role="alert">{t(issue)}</small>}
      <small>{t("authScope")}</small>
    </div>
  );
}
