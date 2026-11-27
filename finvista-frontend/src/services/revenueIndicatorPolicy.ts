import type { ViewLine } from "./financialViewService";

export function revenueIndicatorLines(lines: ViewLine[]): ViewLine[] {
  return lines.filter((line) => {
    if (line.tipo !== "RECEITA") return true;
    if (typeof line.receitaIndicador !== "boolean")
      throw new Error("Atualize o servidor para usar a configuração de receitas por empresa.");
    return line.receitaIndicador;
  });
}
