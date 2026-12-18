import { sql } from "drizzle-orm";
import { connect } from "../src/db/connection.mts";
import { demoReport } from "../src/db/demo-report.mts";

try {
  const { db, close } = connect();
  try {
    const [report] = await db.execute(sql.raw(demoReport));
    console.log(JSON.stringify(report));
    if (report.orders !== 80 || report.lines !== 160 ||
        report.missing_source_codes !== 16 || report.total_eur !== "10620000.00") {
      console.error("Jeu de démonstration absent, modifié ou incomplet.");
      process.exitCode = 1;
    }
  } finally {
    await close();
  }
} catch {
  console.error("Contrôle impossible. Vérifie la connexion avec yarn db:check.");
  process.exitCode = 1;
}
