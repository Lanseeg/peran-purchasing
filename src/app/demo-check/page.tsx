import "server-only";
import { notFound } from "next/navigation";
import { readDemo } from "../../db/read-demo";
import { total, type Data } from "../spend";
import styles from "./report.module.scss";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const eur = new Intl.NumberFormat("fr-FR", {
  style: "currency", currency: "EUR", maximumFractionDigits: 0,
});
const money = (rows: Data) => eur.format(total(rows) / 100);

export default async function DemoCheck() {
  if (process.env.NODE_ENV !== "development") notFound();
  let rows: Data | undefined;
  let issue = "Connexion indisponible. Vérifiez la connexion avec yarn db:check.";
  try {
    rows = await readDemo();
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("DEMO_")) {
      issue = "Les achats diffèrent de la démo attendue. Vérifiez les articles et les taux de change.";
    }
  }
  return (
    <main className={styles.report}>
      <section>
        <header><strong>PERAN <span>PURCHASING</span></strong><a href={rows ? "/demo-db" : "/"}>{rows ? "Ouvrir le bureau PostgreSQL" : "Retour à l’accueil"}</a></header>
        <h1>Hermin Co. · Contrôle des achats</h1>
        {rows ? <>
          <p>PostgreSQL · Lecture seule · {rows.length} groupes sur 40 conformes</p>
          <h2>{money(rows)} <small>de commandes sur quatre ans</small></h2>
          {Array.from(new Set(rows.map(r => r.year))).reverse().map(year => {
            const lines = rows.filter(r => r.year === year);
            return <details key={year}>
              <summary>{year} <b>{money(lines)}</b></summary>
              <div><table>
                <thead><tr><th>Article</th><th>Fournisseur</th><th>Catégorie</th><th>Achats</th></tr></thead>
                <tbody>{lines.map(line => <tr key={line.item}>
                  <td>{line.item}</td><td>{line.supplier}</td><td>{line.category}</td><td>{money([line])}</td>
                </tr>)}</tbody>
              </table></div>
            </details>;
          })}
          <footer>Ouvrez une année pour comparer les articles. Conversion aux taux budgétaires fictifs de chaque exercice.</footer>
        </> : <p role="alert">{issue}</p>}
      </section>
    </main>
  );
}
