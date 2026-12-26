import type { TransactionSql } from "postgres";

// Called only after switching to authenticated and verifying the active membership.
export async function savePersonal(tx: TransactionSql, org: string, input: unknown) {
  if (!input || typeof input !== "object") throw Error("INVALID");
  const p = input as Record<string, unknown>;
  if(p.kind==="items"){
    const codes=p.codes;
    if(!Array.isArray(codes)||!codes.length||codes.length>100||codes.some(c=>typeof c!=="string"||!c||c.length>80))throw Error("INVALID");
    const rows=await tx`select id from peran.items where organization_id=${org} and code in (select jsonb_array_elements_text(${JSON.stringify(codes)}::jsonb))`;
    if(rows.length!==codes.length)throw Error("NO_RECORD");
    await tx`insert into peran.favorite_items (organization_id,user_id,item_id)
      select organization_id,auth.uid(),id from peran.items where organization_id=${org} and code in (select jsonb_array_elements_text(${JSON.stringify(codes)}::jsonb))
      on conflict do nothing`;
    return;
  }
  if (p.kind === "preferences") {
    const { theme, language, animations, chart } = p;
    if ((theme !== "light" && theme !== "dark") || (language !== "fr" && language !== "en") ||
        typeof animations !== "boolean" || (chart !== "percent" && chart !== "amount")) throw Error("INVALID");
    const currency = p.currency;
    if (currency!==undefined && currency!=="EUR" && currency!=="USD" && currency!=="GBP" && currency!=="CNY" && currency!=="JPY" && currency!=="CHF") throw Error("INVALID");
    await tx`insert into peran.user_preferences
      (organization_id,user_id,theme,language,animations,chart_mode,display_currency)
      values (${org},auth.uid(),${theme},${language},${animations},${chart},${currency ?? null})
      on conflict (organization_id,user_id) do update set
        display_currency=coalesce(excluded.display_currency,peran.user_preferences.display_currency),
        theme=excluded.theme, language=excluded.language,
        animations=excluded.animations, chart_mode=excluded.chart_mode`;
    return;
  }
  if ((p.kind !== "supplier" && p.kind !== "item") || typeof p.star !== "boolean" ||
      typeof p.code !== "string" || !p.code.trim() || p.code.length > 200) throw Error("INVALID");
  const source = p.kind === "supplier" ? "suppliers" : "items";
  const column = p.kind === "supplier" ? "supplier_id" : "item_id";
  const [record] = await tx`select id from peran.${tx(source)}
    where organization_id=${org} and code=${p.code.trim()}`;
  if (!record) throw Error("NO_RECORD");
  if (p.star) {
    await tx`insert into peran.${tx("favorite_"+source)} (organization_id,user_id,${tx(column)})
      values (${org},auth.uid(),${record.id}) on conflict do nothing`;
  } else {
    await tx`delete from peran.${tx("favorite_"+source)}
      where organization_id=${org} and user_id=auth.uid() and ${tx(column)}=${record.id}`;
  }
}
