import Papa from "papaparse";
import readXlsxFile from "read-excel-file";
import { parseRows } from "./spend";
export async function ingest(file: File) {
  if (file.size > 2 * 1024 * 1024) throw Error("size");
  if (/\.xlsx$/i.test(file.name)) return parseRows(await readXlsxFile(file));
  if (!/\.csv$/i.test(file.name)) throw Error("format");
  const parsed = Papa.parse<string[]>(
    new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()),
    { skipEmptyLines: "greedy", delimitersToGuess: [";", ",", "\t"] },
  );
  if (parsed.errors.length) throw Error("format");
  return parseRows(parsed.data);
}
export const sample =
  "\ufeffFournisseur;Article;Famille;Année;Montant\r\nArmor;A101;Transport;2025;1500,50\r\nArmor;A101;Transport;2026;1750\r\nKerne;B202;Usinage;2026;2400";
