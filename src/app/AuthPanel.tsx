"use client";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const configured = process.env.NODE_ENV === "development" &&
  url === "https://prvjiechntepgfiyljzh.supabase.co" && key?.startsWith("sb_publishable_");

// No shared server client, callback handling, cookie or persistent browser storage.
let client: SupabaseClient | undefined;
async function authClient() {
  if (!configured || !url || !key || typeof window === "undefined") throw Error("CONFIG");
  const { createClient } = await import("@supabase/supabase-js");
  client ??= createClient(url, key, {
    auth: { persistSession: false, detectSessionInUrl: false, autoRefreshToken: false },
  });
  return client.auth;
}

export function AuthPanel({ email, identify, busy, setBusy }: {
  email: string;
  identify: (email: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const [issue, report] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    setBusy(true);
    report("");
    try {
      const auth = await authClient();
      if (action === "logout") {
        const { error } = await auth.signOut({ scope: "local" });
        if (error) return report("logoutError");
        identify("");
        return;
      }
      if (!email) {
        const { error } = await auth.signInWithPassword({
          email: String(fields.get("email")).trim(),
          password: String(fields.get("password")),
        });
        if (error) return report(error.status === 429 ? "authLimit" : "authFailed");
      }
      // Only display the identity after a separate check with Supabase Auth.
      const { data, error } = await auth.getUser();
      if (error || !data.user?.email) {
        client = undefined;
        identify("");
        return report("authUnverified");
      }
      identify(data.user.email);
    } catch {
      if (action !== "logout") {
        client = undefined;
        identify("");
      }
      report(action === "logout" ? "logoutError" : "authUnverified");
    } finally {
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      setBusy(false);
    }
  }

  if (!configured) return <p role="alert">{t("authConfig")}</p>;
  return (
    <form className="auth-panel" method="post" onSubmit={submit}>
      {email ? <>
        <strong role="status">{email}</strong>
        <p>{t("identityOnly")}</p>
        <button type="submit" value="check" disabled={busy}>{t("recheck")}</button>
        <button type="submit" value="logout" className="primary" disabled={busy}>{t("logout")}</button>
      </> : <>
        <label>{t("authEmail")}
          <input type="email" name="email" autoComplete="username" required disabled={busy} />
        </label>
        <label>{t("authPassword")}
          <input type="password" name="password" autoComplete="current-password" required disabled={busy} />
        </label>
        <button type="submit" className="primary" disabled={busy}>{t("sign")}</button>
      </>}
      {busy && <small role="status">{t("authWait")}</small>}
      {issue && <small role="alert">{t(issue)}</small>}
      <small>{t("authScope")}</small>
    </form>
  );
}
