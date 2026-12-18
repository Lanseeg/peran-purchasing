import "server-only";
import { sql } from "drizzle-orm";
import { connect } from "./connection.mts";
import { demoSpend } from "./demo-report.mts";
import { checkedDemo } from "./demo-spend.ts";

export async function readDemo() {
  if (process.env.NODE_ENV !== "development") throw Error("DEV_ONLY");
  const { db, close } = connect();
  try {
    return await db.transaction(async tx => {
      await tx.execute(sql.raw("set local statement_timeout = '6s'"));
      return checkedDemo(await tx.execute(sql.raw(demoSpend)));
    }, { accessMode: "read only" });
  } finally {
    await close();
  }
}
