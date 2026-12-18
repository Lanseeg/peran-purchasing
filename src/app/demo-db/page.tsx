import { notFound } from "next/navigation";
import { readDemo } from "../../db/read-demo";
import { DatabaseDemo } from "../DemoSource";
import Page from "../page";
import styles from "../demo-check/report.module.scss";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function DemoDesktop() {
  if (process.env.NODE_ENV !== "development") notFound();
  const rows = await readDemo().catch(() => null);
  if (!rows) {
    return (
      <main className={styles.report}>
        <section>
          <h1>Hermin Co. · PostgreSQL</h1>
          <p role="alert">Lecture impossible ou données de démonstration non conformes.</p>
          <a href="/demo-check">Vérifier la connexion et les montants</a>
          <p><a href="/">Retour à l’accueil</a></p>
        </section>
      </main>
    );
  }
  return <DatabaseDemo rows={rows}><Page /></DatabaseDemo>;
}
