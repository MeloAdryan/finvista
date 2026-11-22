import { expensesForFilter } from "./financialPageAdapters";
import type { ViewFilter } from "./financialViewService";
import { API_URL } from "../config/api";
import type { CostBehavior, CostNature } from "./costCenterService";
export interface ExpenseFilters {
  categorias?: string[];
  centros?: string[];
  comportamentos?: string[];
  naturezas?: string[];
  inicio?: string;
  fim?: string;
  centroCusto?: string;
  categoria?: string;
  comportamento?: CostBehavior | "";
  natureza?: CostNature | "";
}
export interface ExpenseRow {
  nome: string;
  atual: number;
  anterior: number;
  diferenca: number;
}
export interface ExpenseAnalysis {
  registros?: { atual: number; anterior: number };
  inicio: string;
  fim: string;
  inicioAnterior: string;
  fimAnterior: string;
  centroCusto: string | null;
  categoria: string | null;
  comportamento: string | null;
  natureza: string | null;
  total: number;
  totalAnterior: number;
  centrosDisponiveis: string[];
  categoriasDisponiveis: string[];
  centros: ExpenseRow[];
  categorias: ExpenseRow[];
  itens: {
    id: number;
    data: string;
    descricao: string;
    valorSelecionado: number;
    valorIntegral: number;
  }[];
}
export async function getExpenseAnalysis(
  filtros: ExpenseFilters,
  signal: AbortSignal,
  viewFilter?: ViewFilter,
  tipo: "DESPESA" | "RECEITA" = "DESPESA",
): Promise<ExpenseAnalysis> {
  if (viewFilter) return expensesForFilter(viewFilter, filtros, signal, tipo);
  if (tipo === "RECEITA")
    throw new Error("Aplique um critério de data para consultar receitas.");
  const params = new URLSearchParams();
  Object.entries(filtros).forEach(([k, v]) => {
    if(Array.isArray(v)) { throw new Error("Seleção múltipla exige o critério financeiro compartilhado."); }
    else if (v) params.set(k, v);
  });
  const r = await fetch(`${API_URL}/api/despesas/analise?${params}`, {
    credentials: "include",
    signal,
    cache: "no-store",
  });
  if (!r.ok)
    throw new Error(
      r.status === 401
        ? "Entre novamente para consultar despesas."
        : "Não foi possível consultar despesas. Confira os filtros e tente novamente.",
    );
  return r.json();
}
