import { Families } from "./Families";
import { Truck, ChartNoAxesCombined, ClipboardList, BookOpenCheck, ClipboardCheck, Users, Box, ChartPie, FolderTree } from "lucide-react";
import { Spend, Suppliers, Items } from "./analytics";
export const modules = {
  spend: { Icon: ChartPie, Panel: Spend },
  supplier: { Icon: Users, Panel: Suppliers },
  item: { Icon: Box, Panel: Items },
  families: { Icon: FolderTree, Panel: Families },
  technical: { Icon: BookOpenCheck, Panel: () => null },
  orders: { Icon: ClipboardList, Panel: () => null },
  reviews: { Icon: ClipboardCheck, Panel: () => null },
  procurement: { Icon: Truck, Panel: () => null },
  lineAnalysis: { Icon: ChartNoAxesCombined, Panel: () => null },
};
export type Module = keyof typeof modules;
export const keys = Object.keys(modules) as Module[];
