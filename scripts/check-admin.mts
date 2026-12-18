import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { connect } from "../src/db/connection.mts";
import { firstAdmin } from "./first-admin.mts";

const project = "prvjiechntepgfiyljzh";
async function run() {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !apply) throw Error("INVALID_INPUT");
  const target = new URL(process.env.PERAN_DATABASE_URL ?? "");
  const direct = target.hostname === `db.${project}.supabase.co` && target.username === "postgres";
  const pool = target.hostname.endsWith(".pooler.supabase.com") && target.username === `postgres.${project}`;
  if ((!direct && !pool) || target.pathname !== "/postgres") throw Error("WRONG_PROJECT");
  const io = createInterface({ input: stdin, output: stdout });
  try {
    console.log("Peran Purchasing ·", project, apply ? "· attribution du rôle admin" : "· lecture seule");
    const uid = (await io.question("User UID du compte de test dans Supabase Auth > ")).trim();
    const email = (await io.question("Adresse e-mail du même compte > ")).trim();
    if (apply && await io.question("Pour créer le premier administrateur, saisir ADMIN > ") !== "ADMIN") {
      console.log("Annulé.");
      return;
    }
    const { db, close } = connect();
    try {
      const status = await db.$client.begin(apply ? "read write" : "read only",
        tx => firstAdmin(tx, uid, email, apply));
      console.log(JSON.stringify({status}));
    } finally { await close(); }
  } finally { io.close(); }
}

try { await run(); } catch (error) {
  const known = ["INVALID_INPUT","WRONG_PROJECT","ACCOUNT_MISMATCH","WORKSPACE_MISMATCH","WORKSPACE_NOT_EMPTY"];
  console.error(error instanceof Error && known.includes(error.message) ? error.message : "CHECK_FAILED");
  process.exitCode = 1;
}
