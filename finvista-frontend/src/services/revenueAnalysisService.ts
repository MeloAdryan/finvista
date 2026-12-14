import { API_URL } from "../config/api";
import { apiFetch } from "../config/http";
import type { ViewFilter, RevenueRule } from "./financialViewService";
export const revenueGroups = {
  SERVICOS: "Serviços",
  PRODUTOS: "Produtos",
  OUTRAS: "Outras receitas",
  NAO_CLASSIFICADA: "A classificar",
} as const;
export type RevenueGroup = keyof typeof revenueGroups;
export type RevenueClassification = {
  clienteId: number;
  versao: number | null;
  grupos: Record<string, RevenueGroup>;
};
export interface RevenuePart {
  empresaId: number;
  empresa: string;
  id: number;
  movimento: string | null;
  chave: string;
  data: string;
  descricao: string;
  documento: string | null;
  categoria: string;
  centro: string;
  grupo: RevenueGroup;
  operacional: boolean;
  valor: number;
  principal: number | null;
  ajuste: number | null;
  liquido: number | null;
  ajusteSemVinculo: boolean;
}
export interface RevenueAnalysis {
  filtro: ViewFilter;
  intervalo: { inicio: string; fim: string };
  hoje: string;
  partes: RevenuePart[];
  empresas: {
    id: number;
    nome: string;
    classificacao: RevenueClassification;
  }[];
  regrasReceita: RevenueRule[];
  exclusoes: Record<string, number>;
  avisos: string[];
  podeClassificar: boolean;
}
async function body<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message =
      response.status === 401
        ? "Entre novamente no FinVista."
        : "Não foi possível consultar as receitas. Confira o backend e a migração da página.";
    try {
      const error = await response.json();
      if (typeof error.mensagem === "string") message = error.mensagem;
    } catch {
      /* resposta sem JSON */
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}
export async function getRevenueAnalysis(
  filter: ViewFilter,
  signal: AbortSignal,
): Promise<RevenueAnalysis> {
  const params = new URLSearchParams();
  for (const key of [
    "criterio",
    "periodo",
    "situacao",
    "referencia",
    "inicio",
    "fim",
    "consolidado",
    "usuarioAtendido",
  ] as const) {
    const value = filter[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  if (filter.situacoes)
    params.set("situacoesJson", JSON.stringify(filter.situacoes));
  const data = await body<RevenueAnalysis>(
    await apiFetch(`${API_URL}/api/receitas/analise?${params}`, {
      signal,
      credentials: "include",
      cache: "no-store",
    }),
  );
  if (
    !Array.isArray(data.partes) ||
    !Array.isArray(data.empresas) ||
    data.filtro.criterio !== filter.criterio ||
    data.filtro.periodo !== filter.periodo
  )
    throw new Error("Resposta incompatível com o critério de receitas.");
  if (
    filter.periodo === "PERSONALIZADO" &&
    (data.intervalo.inicio !== filter.inicio ||
      data.intervalo.fim !== filter.fim)
  )
    throw new Error(
      "O período recebido não corresponde ao filtro aplicado. Atualize a consulta.",
    );
  if (
    !filter.consolidado &&
    (data.empresas.length !== 1 ||
      (filter.clienteId != null && data.empresas[0].id !== filter.clienteId))
  )
    throw new Error("A empresa selecionada mudou. Atualize a página.");
  return data;
}
export async function saveRevenueClassification(
  config: RevenueClassification,
  signal: AbortSignal,
) {
  return body<RevenueClassification>(
    await apiFetch(`${API_URL}/api/receitas/classificacao`, {
      method: "PUT",
      signal,
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    }),
  );
}
export const categoryKey = (text: string) =>
  (text.trim() || "Sem categoria")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLowerCase();
export const revenueCents = (value: number) => {
  if (!Number.isFinite(value))
    throw new Error("Valor financeiro inválido na análise.");
  const cents = Math.round(value * 100);
  if (!Number.isSafeInteger(cents))
    throw new Error("Valor financeiro fora da precisão disponível.");
  return cents;
};
export const sumRevenue = (
  parts: RevenuePart[],
  key: "valor" | "principal" | "liquido" | "ajuste",
  requireAll = false,
): number | null => {
  if (requireAll && parts.some((p) => p[key] == null)) return null;
  let cents = 0;
  for (const part of parts) {
    cents += revenueCents(part[key] ?? 0);
    if (!Number.isSafeInteger(cents))
      throw new Error("Total financeiro fora da precisão disponível.");
  }
  return cents / 100;
};
export function monthlyRevenue(
  parts: RevenuePart[],
  start: string,
  end: string,
  today: string,
) {
  const months: {
    mes: string;
    valor: number;
    bruto: number | null;
    liquido: number | null;
    ajustes: number | null;
    quantidade: number;
    medio: number | null;
    parcial: boolean;
  }[] = [];
  const grouped = new Map<string, RevenuePart[]>();
  for (const part of parts) {
    const key = part.data.slice(0, 7);
    const rows = grouped.get(key) ?? [];
    rows.push(part);
    grouped.set(key, rows);
  }
  const last = end.slice(0, 7);
  let month = start.slice(0, 7);
  while (month <= last) {
    const rows = grouped.get(month) ?? [],
      positive = rows.filter((p) => p.valor > 0 && !p.ajusteSemVinculo);
    const count = new Set(positive.map((p) => `${p.empresaId}:${p.id}`)).size;
    const [year, number] = month.split("-").map(Number),
      monthEnd = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
    months.push({
      mes: month,
      valor: sumRevenue(rows, "valor") ?? 0,
      bruto: sumRevenue(rows, "principal", true),
      liquido: sumRevenue(rows, "liquido", true),
      ajustes: sumRevenue(rows, "ajuste", true),
      quantidade: count,
      medio: count ? (sumRevenue(positive, "valor") ?? 0) / count : null,
      parcial:
        start > `${month}-01` ||
        end < monthEnd ||
        (today >= `${month}-01` && today < monthEnd),
    });
    month = `${number === 12 ? year + 1 : year}-${String(number === 12 ? 1 : number + 1).padStart(2, "0")}`;
    if (months.length > 3613)
      throw new Error("Intervalo mensal muito extenso.");
  }
  return months;
}
export function revenueSummary(
  parts: RevenuePart[],
  start: string,
  end: string,
  today: string,
) {
  const monthly = monthlyRevenue(parts, start, end, today),
    positive = parts.filter((p) => p.valor > 0 && !p.ajusteSemVinculo);
  const count = new Set(positive.map((p) => `${p.empresaId}:${p.id}`)).size,
    value = sumRevenue(parts, "valor") ?? 0;
  return {
    valor: value,
    bruto: sumRevenue(parts, "principal", true),
    liquido: sumRevenue(parts, "liquido", true),
    ajustes: sumRevenue(parts, "ajuste", true),
    quantidade: count,
    medio: count ? (sumRevenue(positive, "valor") ?? 0) / count : null,
    mediaMensal: monthly.length ? value / monthly.length : null,
    monthly,
  };
}
