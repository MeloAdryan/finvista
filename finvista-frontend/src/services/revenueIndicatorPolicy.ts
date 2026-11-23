import type { ViewLine } from "./financialViewService";

export function revenueIndicatorLines(lines: ViewLine[]): ViewLine[] {
  return lines.filter((line) => line.tipo !== "RECEITA" ||
    line.centro?.trim().toLowerCase() === "receita");
}
