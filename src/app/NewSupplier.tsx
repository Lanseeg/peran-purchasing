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
  const [editing, edit] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [draft, preview] = useState<SupplierInput | null>(null);
  const [issue, report] = useState("");
  const [created, saved] = useState<SupplierInput | null>(null);

  function clear() {
    edit(false);
    preview(null);
    report("");
    setCode("");
    setName("");
  }
  if (!editing) return <div className="new-supplier">
    <button className="primary" disabled={busy} onClick={() => { saved(null); edit(true); }}>
      <Plus size={18}/>{t("newSupplier")}
    </button>
    {created && <p role="status">{t("supplierSaved")} · {created.code} — {created.name}</p>}
  </div>;

  return <section className="new-supplier">
    <h3>{t("newSupplier")}</h3>
    <small>{organization}</small>
    {draft ? <>
      <p><b>{draft.code}</b> · {draft.name}</p>
      <p>{t("supplierConfirm")}</p>
      <button className="primary" disabled={busy} onClick={async () => {
        const error = await submit(draft);
        if (error) { report(error); preview(null); return; }
        saved(draft);
        clear();
      }}>{t(busy ? "authWait" : "supplierCreate")}</button>
      <button disabled={busy} onClick={() => preview(null)}>{t("supplierBack")}</button>
    </> : <form onSubmit={event => {
      event.preventDefault();
      const input = supplierInput({code,name});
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
      {issue && <strong role="alert">{t(issue)}</strong>}
      <button className="primary" disabled={busy} type="submit">{t("supplierPreview")}</button>
    </form>}
    <button disabled={busy} onClick={clear}>{t("cancel")}</button>
  </section>;
}
