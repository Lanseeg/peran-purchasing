"use client";
import { useState, useEffect, useRef } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { i18n, languages } from "./i18n";
import {
  Settings,
  Power, RefreshCw, Home,
  CircleHelp,
  Sun,
  Moon,
  UploadCloud,
  Wrench,
  X,
  Minus,
  Maximize2,
  Minimize2,
  Grip,
  ArrowRight,
  Download,
  Languages,
} from "lucide-react";
import { Workspace } from "./Workspace";
import { Display } from "./Personal";
import { AuthPanel, useAccount } from "./AuthPanel";
import { useDemoSource } from "./DemoSource";
import { demo, total, type Data } from "./spend";
import { ingest, sample } from "./import";
import { CatalogProvider } from "./Families";
import { keys, modules, type Module } from "./registry";
import { useMoney } from "./analytics";
import { useDesktop } from "./useDesktop";
type Dataset = { data: Data; name: string };
export default function Page() {
  return (
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>
  );
}
function App() {
  const session = useAccount();
  const { account: identity, busy: authBusy, selected } = session;
  const canCreate = selected && ["admin","buyer"].includes(selected.role) &&
    selected.id !== "dd08d32b-78fb-4666-a68d-5b63a633c701";
  const base = useDemoSource();
  const database = base !== demo;
  const { t } = useTranslation(),
    money = useMoney();
  const workspace = session.workspace;
  const [light, L] = useState(false),
    [demoOpen, A] = useState(false),
    [popup, D] = useState(""),
    [drag, G] = useState(false);
  const [links, setLinks] = useState<Partial<Record<"item" | "supplier", { name: string; id: number }>>>({});
  const active = demoOpen || Boolean(workspace);
  const desk = useDesktop(active);
  const [sets, S] = useState<Dataset[]>([]),
    [index, I] = useState(0),
    [year, Y] = useState(""),
    [pending, B] = useState<Dataset>(),
    [error, E] = useState("");
  const [windows, W] = useState<Module[]>(["spend", "supplier"]),
    [mini, M] = useState<Module[]>([]);
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null),
    sequence = useRef(0);
  const data = sets[index - 1]?.data ?? base,
    filtered = year ? data.filter((row) => String(row.year) === year) : data;
  const prefs = selected?.preferences;
  useEffect(() => {
    if (database) A(true);
  }, [database]);
  useEffect(() => {
    let light = false, lang = "fr";
    try {
      light = localStorage.getItem("pp.light") === "true";
      const local = localStorage.getItem("pp.lang");
      if (local && Object.hasOwn(languages, local)) lang = local;
    } catch {}
    L(prefs?.theme ? prefs.theme === "light" : light);
    const chosen = prefs?.language ?? lang;
    void i18n.changeLanguage(chosen);
    document.documentElement.lang = chosen;
  }, [identity?.id, selected?.id, prefs?.theme, prefs?.language, session.saved]);
  function language(lang: string) {
    void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    if (identity) return;
    try {
      localStorage.setItem("pp.lang", lang);
    } catch {}
  }
  function theme() {
    L(!light);
    if (identity) return;
    try {
      localStorage.setItem("pp.light", String(!light));
    } catch {}
  }
  useEffect(() => {
    if (popup) dialog.current?.showModal();
    else dialog.current?.close();
  }, [popup]);
  function cancel() {
    sequence.current++;
    D("");
    B(undefined);
    E("");
  }
  function reset(i: number) {
    setLinks({});
    I(i);
    Y("");
    W(["spend", "supplier"]);
    M([]);
  }
  function start() {
    cancel();
    A(true);
  }
  async function load(f?: File) {
    if (!f || workspace || !demoOpen) return;
    if (sets.length >= 5) {
      E("max");
      D("tools");
      return;
    }
    const ticket = ++sequence.current;
    D("busy");
    E("");
    try {
      const rows = await ingest(f);
      if (ticket !== sequence.current) return;
      B({ name: f.name, data: rows });
      D("preview");
    } catch (e) {
      if (ticket !== sequence.current) return;
      const m = e instanceof Error ? e.message : "";
      E(["headers", "size"].includes(m) || /^\d+$/.test(m) ? m : "error");
      D("tools");
    }
  }
  function open(key: Module) {
    desk.focus(key);
    M(mini.filter((x) => x !== key));
    W([key, ...windows.filter((x) => x !== key)]);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function visit(kind: "item" | "supplier", name: string) {
    setLinks(old => ({ ...old, [kind]: { name, id: (old[kind]?.id ?? 0) + 1 } }));
    open(kind);
    requestAnimationFrame(() => {
      const panel = document.querySelector<HTMLElement>("main article." + kind);
      panel?.querySelector(".content")?.scrollTo(0, 0);
      panel?.querySelector<HTMLElement>(".summary h3")?.focus({ preventScroll: true });
    });
  }
  const languageSelect = (
    <label className="lang">
      <Languages size={18} />
      <select
        aria-label={t("language")}
        value={i18n.language}
        onChange={(e) => language(e.target.value)}
      >
        {Object.keys(languages).map((x) => (
          <option key={x} value={x}>
            {x.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <Display.Provider value={{light, animations:prefs?.animations ?? true, chart:prefs?.chart ?? "percent"}}>
    <div
      className={"shell " + (light ? "light " : "") + (drag ? "drag" : "")}
      onDragOver={(e) => {
        e.preventDefault();
        if (demoOpen && !workspace && !popup) G(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) G(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        G(false);
        if (demoOpen && !workspace && !popup) {
          if (e.dataTransfer.files.length === 1) load(e.dataTransfer.files[0]);
          else {
            E("format");
            D("tools");
          }
        }
      }}
    >
      <header>
        <b className="brand">
          PERAN <span>PURCHASING</span>
        </b>
        {workspace ? <b className="workspace-name">{selected?.name}</b> : active && (
          <>
            <small className="badge">{index ? t("localFile") : database ? "PostgreSQL" : t("demo")}</small>
            <select
              className="source"
              aria-label={t("source")}
              onChange={(e) => reset(+e.target.value)}
              value={index}
            >
              <option value={0}>{database ? "Hermin Co. · PostgreSQL" : t("reset")}</option>
              {sets.map(({ name }, i) => (
                <option key={i} value={i + 1}>
                  {i + 1} · {name}
                </option>
              ))}
            </select>
          </>
        )}
        {languageSelect}
        <button title={t("help")} onClick={() => D("help")}>
          <CircleHelp />
        </button>
        <button title={t("settings")} onClick={() => D("settings")}>
          <Settings />
        </button>
        {workspace ? (
          <button title={t("backHome")} disabled={authBusy} onClick={() => { session.leave(); reset(0); }}><Home /></button>
        ) : active && (
          <button title={t("exit")} onClick={() => D("exit")}>
            <Power />
          </button>
        )}
      </header>
      {!active ? (
        <section className="welcome">
          <div className="login">
            <h1>{selected?.name ?? t("title")}</h1>
            {selected && <p className="account-role">{t("role_" + selected.role)}</p>}
            {selected && !database && (
              <button className="tour open-workspace" disabled={authBusy}
                onClick={() => { reset(0); void session.request("workspace"); }}>
                {t("openWorkspace")} <ArrowRight />
              </button>
            )}
            <button className={selected ? "demo-choice" : "tour"} disabled={authBusy} onClick={start}>
              {!selected && <small>{t(identity ? "demo" : "no")}</small>}
              {t("tour")} <ArrowRight />
            </button>
            {process.env.NODE_ENV === "development" && (
              <a className="db-link" href={database ? "/" : "/demo-db"}>
                {t(database ? "localDesk" : "dbDesk")} <ArrowRight size={16} />
              </a>
            )}
            <div className="pair">
              {identity
                ? <button disabled={authBusy} onClick={() => D("sign")}>{t("account")}</button>
                : <button onClick={() => D("register")}>{t("register")}</button>}
              {identity
                ? <button disabled={authBusy} onClick={async () => {
                    await session.request("logout");
                  }}>{t("logout")}</button>
                : <button disabled={authBusy} onClick={() => D("sign")}>{t("sign")}</button>}
            </div>
            {session.issue && !popup && <p role="alert">{t(session.issue)}</p>}
          </div>
        </section>
      ) : (
        <>
          <nav>
            {keys.map((key) => {
              const { Icon } = modules[key];
              return (
                <button
                  key={key}
                  aria-pressed={windows.includes(key) && !mini.includes(key)}
                  onClick={() => open(key)}
                >
                  <Icon />
                  {t(key)}
                </button>
              );
            })}
            {workspace ? <button onClick={() => D("sign")}><Settings />{t("account")}</button> :
            <button onClick={() => D("tools")}>
              <Wrench />
              {t("tools")}
            </button>}
          </nav>
          <CatalogProvider>
          <main ref={desk.main} className={desk.floating ? "floating" : ""}>
            {windows
              .filter((k) => !mini.includes(k))
              .map((k) => {
                const { Panel, Icon } = modules[k];
                const target = k === "supplier" || k === "item" ? links[k] : undefined;
                const win = desk.frame(k);
                const toggleLabel = t(win.maximized ? "restore" : "maximize");
                return (
                  <article
                    key={k}
                    className={k}
                    style={win.style}
                    onPointerDown={() => desk.focus(k)}
                    onFocus={() => desk.focus(k)}
                  >
                    <div
                      className="bar"
                      {...win.handle("move")}
                      tabIndex={desk.floating ? 0 : undefined}
                      aria-label={t("move")}
                      onDoubleClick={(e) => {
                        if (
                          desk.floating &&
                          !(e.target as Element).closest("button")
                        )
                          win.toggle();
                      }}
                    >
                      <Icon size={20} />
                      <h2>{t(k)}</h2>
                      <small>{workspace ? t((k === "supplier" || k === "families" || k === "item") && canCreate ? "catalogLabel" : "readOnly") : year || t("all")}</small>
                      {desk.floating && (
                        <button title={toggleLabel} onClick={win.toggle}>
                          {win.maximized ? <Minimize2 /> : <Maximize2 />}
                        </button>
                      )}
                      <button title={t("min")} onClick={() => M([...mini, k])}>
                        <Minus />
                      </button>
                      <button
                        title={t("close")}
                        onClick={() => W(windows.filter((x) => x !== k))}
                      >
                        <X />
                      </button>
                    </div>
                    <div className="content">
                      {workspace ? <Workspace data={workspace} panel={k} open={open}
                        articles={{
                          search:filter=>session.request("workspace",undefined,undefined,undefined,filter),
                          save:canCreate ? input=>session.request("item",undefined,input) : undefined,
                        }}
                        classify={canCreate ? input=>session.request("segment",undefined,input) : undefined}
                        actions={{busy:authBusy,organization:workspace.id,expectedUser:identity?.id ?? "",
                          search:filter => session.request("workspace",undefined,undefined,filter),
                          edit:canCreate ? input=>session.request("editSupplier",undefined,input) : undefined}}
                        creation={canCreate && selected ? {
                          organization:selected.name, busy:authBusy,
                          submit:input => session.request("createSupplier",undefined,input),
                        } : undefined}/> :
                      <Panel
                        key={index + "-" + (k === "spend" ? "" : year) + "-" + target?.id}
                        visit={visit}
                        target={target?.name}
                        data={data}
                        filtered={filtered}
                        year={year}
                        select={(value) => { setLinks({}); Y(value); }}
                      />}
                    </div>
                    {desk.floating && !win.maximized && (
                      <button
                        className="grip"
                        title={t("resize")}
                        {...win.handle("resize")}
                      >
                        <Grip size={16} />
                      </button>
                    )}
                  </article>
                );
              })}
          </main>
          </CatalogProvider>
          <footer>
            {mini.map((k) => (
              <button key={k} onClick={() => open(k)}>
                {t(k)}
              </button>
            ))}
            {workspace ? <button className="refresh-workspace" disabled={authBusy}
              onClick={() => session.request("workspace")}><RefreshCw size={17}/>{t(authBusy ? "authWait" : "refreshData")}</button> :
            <button className="drop" onClick={() => file.current?.click()}>
              <UploadCloud />
              {t("drop")} <small>CSV · XLSX</small>
            </button>}
          </footer>
        </>
      )}
      <button className="switch" title={t("theme")} onClick={theme}>
        <Sun />
        <Moon />
      </button>
      <input
        hidden
        ref={file}
        type="file"
        accept=".csv,.xlsx"
        onChange={(e) => {
          load(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <dialog ref={dialog} onCancel={e => authBusy ? e.preventDefault() : cancel()}>
        <button className="close" disabled={authBusy} title={t("close")} onClick={cancel}>
          <X />
        </button>
        <h2>{popup ? t(popup === "sign" && identity ? "account" : popup) : ""}</h2>
        {popup === "settings" ? (
          <>
            {identity && <button className="primary" onClick={() => D("sign")}>{t("account")}</button>}
            {active && (
              <button
                className="primary"
                onClick={() => {
                  desk.reset();
                  W(["spend", "supplier"]);
                  M([]);
                  cancel();
                }}
              >
                {t("arrange")}
              </button>
            )}
            <p>{t("language")}</p>
            {languageSelect}
            <p>{t("theme")}</p>
            <button className="primary" onClick={theme}>
              {t(light ? "dark" : "light")}
            </button>
          </>
        ) : popup === "exit" ? (
          <>
            <p>{t("local")}</p>
            <button
              className="primary"
              onClick={() => {
                cancel();
                S([]);
                reset(0);
                if (database) window.location.assign("/");
                else A(false);
              }}
            >
              {t("exit")}
            </button>
          </>
        ) : popup === "help" && workspace ? (
          <p>{t("workspaceHelp")}</p>
        ) : popup === "help" || popup === "tools" ? (
          <>
            {error && (
              <p role="alert">
                {/^\d+$/.test(error)
                  ? t("line") + " " + error
                  : t(error === "format" ? "error" : error)}
              </p>
            )}
            {popup === "help" && <p>{t("how")}</p>}
            <p>{t("info")}</p>
            <b>{t("columns")}</b>
            <p>{t("local")}</p>
            <a
              download="peran.csv"
              href={"data:text/csv;charset=utf-8," + encodeURIComponent(sample)}
            >
              <Download size={18} />
              {t("sample")}
            </a>
            <button
              className="primary"
              onClick={() => (active ? file.current?.click() : start())}
            >
              {t(active ? "load" : "tour")}
            </button>
          </>
        ) : popup === "preview" && pending ? (
          <>
            <p>{pending.name}</p>
            <h3>
              {pending.data.length} {t("rows")} · {money(total(pending.data))}
            </h3>
            {pending.data.slice(0, 3).map((r, i) => (
              <p key={i}>
                {r.year} · {r.supplier} · {r.item} · {money(r.cents)}
              </p>
            ))}
            <p>{t("local")}</p>
            <button
              className="primary"
              onClick={() => {
                S([...sets, pending]);
                reset(sets.length + 1);
                cancel();
              }}
            >
              {t("apply")}
            </button>{" "}
            <button onClick={cancel}>{t("cancel")}</button>
          </>
        ) : popup === "sign" && process.env.NODE_ENV === "development" ? (
          <AuthPanel session={session} />
        ) : popup === "sign" || popup === "register" ? (
          <>
            <p>{t("soon")}</p>
            <button className="primary" onClick={start}>
              {t("tour")}
            </button>
          </>
        ) : null}
      </dialog>
    </div>
    </Display.Provider>
  );
}
