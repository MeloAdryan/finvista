import type { RevenueGroup, RevenuePart } from "./revenueAnalysisService";
import type { ViewFilter } from "./financialViewService";

export type ReconciliationBasis = "CRITERIO" | "LIQUIDO";
export interface ReconciliationSelection {
  groups?: readonly string[];
  categories?: readonly string[];
}
export const outsideReasonNames = {
  AJUSTE_SEM_VINCULO: "Ajustes sem vínculo proporcional seguro",
  SEM_CENTRO: "Sem centro de custo",
  CENTRO_A_REVISAR: "Centro a revisar",
  EMPRESTIMOS: "Centros de empréstimos e financiamentos",
  APLICACOES: "Centros de aplicações e resgates",
  OUTROS_CENTROS: "Demais centros fora da regra da empresa",
} as const;
export type OutsideReason = keyof typeof outsideReasonNames;

export function outsideReason(part: RevenuePart): OutsideReason {
  if (part.operacional)
    throw new Error("A receita operacional não tem motivo de exclusão.");
  if (part.ajusteSemVinculo) return "AJUSTE_SEM_VINCULO";
  const center = (part.centro ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (["", "sem centro", "sem centro de custo"].includes(center))
    return "SEM_CENTRO";
  if (center === "centro a revisar") return "CENTRO_A_REVISAR";
  if (/\b(emprestimos?|financiamentos?)\b/u.test(center)) return "EMPRESTIMOS";
  if (/\b(aplicacoes|aplicacao|resgates?)\b/u.test(center)) return "APLICACOES";
  return "OUTROS_CENTROS";
}

const groupKeys: RevenueGroup[] = [
  "SERVICOS",
  "PRODUTOS",
  "OUTRAS",
  "NAO_CLASSIFICADA",
];
export const defaultReconciliationBasis = (
  criterion: ViewFilter["criterio"],
): ReconciliationBasis =>
  criterion === "COMPETENCIA" ? "CRITERIO" : "LIQUIDO";

function cents(value: number): number {
  if (!Number.isFinite(value) || !Number.isSafeInteger(Math.round(value * 100)))
    throw new Error("Há um valor financeiro inválido na conciliação.");
  return Math.round(value * 100);
}
function add(a: number, b: number): number {
  const result = a + b;
  if (!Number.isSafeInteger(result))
    throw new Error("O total excede a precisão da conciliação.");
  return result;
}
export function selectedOperational(
  part: RevenuePart,
  selection: ReconciliationSelection,
): boolean {
  return (
    part.operacional &&
    (!selection.groups || selection.groups.includes(part.grupo)) &&
    (!selection.categories || selection.categories.includes(part.categoria))
  );
}

export function reconcileRevenue(
  parts: readonly RevenuePart[],
  criterion: ViewFilter["criterio"],
  selection: ReconciliationSelection = {},
  basis: ReconciliationBasis = defaultReconciliationBasis(criterion),
) {
  if (criterion === "COMPETENCIA" && basis === "LIQUIDO")
    throw new Error("O critério Competência não informa o líquido financeiro.");
  const keys = new Set<string>();
  for (const part of parts) {
    const key = `${part.empresaId}:${part.chave}`;
    if (
      !part.chave ||
      typeof part.operacional !== "boolean" ||
      typeof part.ajusteSemVinculo !== "boolean" ||
      !Number.isSafeInteger(part.empresaId) ||
      !Number.isSafeInteger(part.id) ||
      keys.has(key) ||
      !groupKeys.includes(part.grupo)
    )
      throw new Error(
        "Há rateios repetidos ou identificadores inválidos na conciliação. Recarregue os dados.",
      );
    keys.add(key);
  }
  const raw = (part: RevenuePart) =>
    basis === "LIQUIDO" ? part.liquido : part.valor;
  const amount = (rows: readonly RevenuePart[]): number | null => {
    let total = 0;
    for (const row of rows) {
      const value = raw(row);
      if (value == null) return null;
      total = add(total, cents(value));
    }
    return total;
  };

  for (const row of parts) {
    const value = raw(row);
    if (value != null) cents(value);
  }
  const operational = parts.filter((part) => part.operacional);
  const outside = parts.filter((part) => !part.operacional);
  const selected = operational.filter((part) =>
    selectedOperational(part, selection),
  );
  const filteredOut = operational.filter(
    (part) => !selectedOperational(part, selection),
  );
  const total = amount(parts),
    outsideTotal = amount(outside),
    operationalTotal = amount(operational);
  const selectedTotal = amount(selected),
    filteredTotal = amount(filteredOut);
  const residual =
    total != null &&
    outsideTotal != null &&
    filteredTotal != null &&
    selectedTotal != null
      ? add(add(add(total, -outsideTotal), -filteredTotal), -selectedTotal)
      : null;
  const percent = (value: number | null) =>
    value != null && total != null && total > 0 ? (value / total) * 100 : null;
  const count = (rows: readonly RevenuePart[]) =>
    new Set(rows.map((p) => `${p.empresaId}:${p.id}`)).size;
  const metric = (rows: readonly RevenuePart[]) => {
    const value = amount(rows);
    return {
      value: value == null ? null : value / 100,
      percent: percent(value),
      allocations: rows.length,
      entries: count(rows),
    };
  };
  const reasons = (Object.keys(outsideReasonNames) as OutsideReason[])
    .map((reason) => {
      const rows = outside.filter((p) => outsideReason(p) === reason);
      return { reason, label: outsideReasonNames[reason], ...metric(rows) };
    })
    .filter((row) => row.allocations > 0);
  const groups = groupKeys.map((group) => {
    const rows = operational.filter((p) => p.grupo === group);
    return {
      group,
      available: metric(rows),
      selected: metric(rows.filter((p) => selectedOperational(p, selection))),
    };
  });
  const outsideDetails = new Map<string, RevenuePart[]>();
  for (const part of outside) {
    const key = JSON.stringify([
      outsideReason(part),
      part.empresaId,
      part.centro,
      part.categoria,
    ]);
    const rows = outsideDetails.get(key) ?? [];
    rows.push(part);
    outsideDetails.set(key, rows);
  }
  const details = [...outsideDetails.values()].map((rows) => ({
    reason: outsideReason(rows[0]),
    companyId: rows[0].empresaId,
    company: rows[0].empresa,
    center: rows[0].centro,
    category: rows[0].categoria,
    ...metric(rows),
  }));
  const money = (value: number | null) => (value == null ? null : value / 100);
  return {
    basis,
    total: money(total),
    outside: money(outsideTotal),
    operational: money(operationalTotal),
    filteredOut: money(filteredTotal),
    selected: money(selectedTotal),
    residual: money(residual),
    status:
      residual == null
        ? ("INCOMPLETA" as const)
        : residual === 0
          ? ("FECHA" as const)
          : ("DIVERGENTE" as const),
    unavailable: parts.filter((part) => raw(part) == null).length,
    allocations: parts.length,
    entries: count(parts),
    groups,
    reasons,
    details,
    percentages: {
      outside: percent(outsideTotal),
      operational: percent(operationalTotal),
      filteredOut: percent(filteredTotal),
      selected: percent(selectedTotal),
    },
    localFilters:
      selection.groups !== undefined || selection.categories !== undefined,
  };
}
