import { Families } from "./Families";
import { Users, Box, ChartPie, FolderTree } from "lucide-react";
import { Spend, Suppliers, Items } from "./analytics";
export const modules = {
  spend: { Icon: ChartPie, Panel: Spend },
  supplier: { Icon: Users, Panel: Suppliers },
  item: { Icon: Box, Panel: Items },
  families: { Icon: FolderTree, Panel: Families },
};
export type Module = keyof typeof modules;
export const keys = Object.keys(modules) as Module[];
