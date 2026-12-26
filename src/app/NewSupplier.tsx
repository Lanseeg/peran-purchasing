import {Loading} from "./Loading";
import {createPortal} from "react-dom";
import {DeskTools} from "./DeskTools";
import {useContext,useRef,useEffect} from "react";
import {PhoneField} from "./PhoneField";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus } from "lucide-react";
import { supplierInput, type SupplierInput } from "../db/create-supplier";

export type Creation = {
  organization: string;
  busy: boolean;
  submit: (input: SupplierInput) => Promise<string | void>;
};

export function NewSupplier({ organization, busy, submit }: Creation) {
  const {t} = useTranslation();
  const {supplierBar}=useContext(DeskTools);
  const panel=useRef<HTMLElement>(null);
  const [editing, edit] = useState(false);
  useEffect(()=>{
    if(editing){
      panel.current?.closest(".content")?.scrollTo(0,0);
      panel.current?.querySelector("input")?.focus({preventScroll:true});
    }
  },[editing]);
  const [code, setCode] = useState("");
  const [phones,setPhones]=useState<string[]>([]);
  const [name, setName] = useState("");
  const [draft, preview] = useState<SupplierInput | null>(null);
  const [issue, report] = useState("");
  const [created, saved] = useState<SupplierInput | null>(null);

  function clear() {
    edit(false);
    preview(null);
    report("");
    setCode("");
    setName("");setPhones([]);
  }
  if(!editing)return <>
    {supplierBar&&createPortal(<button title={t("newSupplier")} aria-label={t("newSupplier")} disabled={busy}
      onClick={()=>{saved(null);edit(true);}}><Plus size={18}/></button>,supplierBar)}
    {created&&<p role="status">{t("supplierSaved")} {"\u00b7"} {created.code} {"\u2014"} {created.name}</p>}
  </>;
  return <section className="new-supplier" ref={panel}>
    <h3>{t("newSupplier")}</h3>
    <small>{organization}</small>
    {draft ? <>
      <p><b>{draft.code}</b> · {draft.name}</p>
      {draft.phone&&<p>{phones.join(" / ")}</p>}
      <p>{t("supplierConfirm")}</p>
      <button className="primary" disabled={busy} onClick={async () => {
        const error = await submit(draft);
        if (error) { report(error); preview(null); return; }
        saved(draft);
        clear();
      }}>{t("supplierCreate")}{busy&&<Loading compact label=""/>}</button>
      <button disabled={busy} onClick={() => preview(null)}>{t("supplierBack")}</button>
    </> : <form onSubmit={event => {
      event.preventDefault();
      const input = supplierInput({code,name,phone:phones[0],extraPhones:phones.slice(1)});
      report(input ? "" : "invalidSupplier");
      preview(input);
    }}>
      <label>{t("supplierCode")}
        <input required autoComplete="off" maxLength={80} value={code}
          onChange={e => { setCode(e.target.value); report(""); }} />
      </label>
      <label>{t("supplierName")}
        <input required autoComplete="off" maxLength={200} value={name}
          onChange={e => { setName(e.target.value); report(""); }} />
      </label>
      <PhoneField values={phones} change={setPhones}/>
      {issue && <strong role="alert">{t(issue)}</strong>}
      <button className="primary" disabled={busy} type="submit">{t("supplierPreview")}</button>
    </form>}
    <button disabled={busy} onClick={clear}>{t("cancel")}</button>
  </section>;
}
