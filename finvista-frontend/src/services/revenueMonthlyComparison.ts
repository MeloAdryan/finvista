import type { RevenueAnalysis, RevenuePart } from "./revenueAnalysisService";
import type {
  ReconciliationBasis,
  ReconciliationSelection,
} from "./revenueReconciliation";

export const monthPeriodNames = {
  ENCERRADO: "Mês encerrado",
  PARCIAL: "Recorte parcial do mês",
  EM_ANDAMENTO: "Mês em andamento",
  FUTURO: "Mês futuro",
} as const;
export type MonthPeriod = keyof typeof monthPeriodNames;
export interface RevenueComparisonMonth {
  month: string;
  period: MonthPeriod;
  fullRange: boolean;
  sourceAllocations: number;
  sourceCompanies: number;
  companiesWithoutRecords: number[];
  selectedAllocations: number;
  entries: number;
  value: number | null;
  missingValues: number;
  eligible: boolean;
  reason: string;
}
export interface RevenueMonthlyResult {
  start: string;
  end: string;
  today: string;
  basis: ReconciliationBasis;
  companyCount: number;
  months: RevenueComparisonMonth[];
  eligibleCount: number;
  averageClosed: number | null;
  best: { value: number; months: string[] } | null;
  worst: { value: number; months: string[] } | null;
  latestClosedMonth: string | null;
}

function date(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value) || Number(value.slice(0, 4)) < 1000)
    throw new Error("Data inválida nos comparativos mensais.");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    throw new Error("Data inválida nos comparativos mensais.");
  return value;
}
function monthEnd(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}
function nextMonth(month: string, offset = 1): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}
function cents(value: number): number {
  const amount = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(amount))
    throw new Error("Valor financeiro inválido nos comparativos mensais.");
  return amount;
}
function add(a: number, b: number): number {
  const value = a + b;
  if (!Number.isSafeInteger(value))
    throw new Error("Total fora da precisão dos comparativos mensais.");
  return value;
}

export function buildRevenueMonthlyComparison(
  data: Pick<
    RevenueAnalysis,
    "partes" | "filtro" | "intervalo" | "hoje" | "empresas"
  >,
  selection: ReconciliationSelection = {},
  basis: ReconciliationBasis = "CRITERIO",
): RevenueMonthlyResult {
  const start = date(data.intervalo.inicio),
    end = date(data.intervalo.fim),
    today = date(data.hoje);
  if (end < start)
    throw new Error("O intervalo dos comparativos está invertido.");
  if (basis === "LIQUIDO" && data.filtro.criterio === "COMPETENCIA")
    throw new Error("Competência não informa líquido financeiro.");
  const companies = new Set(data.empresas.map((company) => company.id));
  if (!companies.size)
    throw new Error("As empresas dos comparativos não estão disponíveis.");
  const groups =
    selection.groups === undefined ? null : new Set(selection.groups);
  const categories =
    selection.categories === undefined ? null : new Set(selection.categories);
  const seen = new Set<string>();
  const source = new Map<string, number>();
  const sourceCompanies = new Map<string, Set<number>>();
  const selected = new Map<
    string,
    {
      amount: number;
      missing: number;
      allocations: number;
      entries: Set<string>;
    }
  >();
  for (const part of data.partes) {
    validatePart(part, companies, seen, start, end);
    const sourceValue = basis === "LIQUIDO" ? part.liquido : part.valor;
    if (sourceValue != null) cents(sourceValue);
    const month = part.data.slice(0, 7);
    source.set(month, (source.get(month) ?? 0) + 1);
    const companyIds = sourceCompanies.get(month) ?? new Set<number>();
    companyIds.add(part.empresaId);
    sourceCompanies.set(month, companyIds);
    if (
      !part.operacional ||
      (groups && !groups.has(part.grupo)) ||
      (categories && !categories.has(part.categoria))
    )
      continue;
    const bucket = selected.get(month) ?? {
      amount: 0,
      missing: 0,
      allocations: 0,
      entries: new Set<string>(),
    };
    const value = basis === "LIQUIDO" ? part.liquido : part.valor;
    if (value == null) bucket.missing++;
    else bucket.amount = add(bucket.amount, cents(value));
    bucket.allocations++;
    bucket.entries.add(`${part.empresaId}:${part.id}`);
    selected.set(month, bucket);
  }
  const months: RevenueComparisonMonth[] = [];
  for (let month = start.slice(0, 7); month <= end.slice(0, 7); ) {
    if (months.length >= 3613)
      throw new Error("Intervalo muito extenso para comparar meses.");
    const first = `${month}-01`,
      last = monthEnd(month);
    const fullRange = start <= first && end >= last;
    const period: MonthPeriod =
      first > today
        ? "FUTURO"
        : last >= today
          ? "EM_ANDAMENTO"
          : !fullRange
            ? "PARCIAL"
            : "ENCERRADO";
    const sourceAllocations = source.get(month) ?? 0;
    const companyIds = sourceCompanies.get(month) ?? new Set<number>();
    const companiesWithoutRecords = [...companies].filter(
      (company) => !companyIds.has(company),
    );
    const bucket = selected.get(month);
    const missingValues = bucket?.missing ?? 0;
    // Sem registros na origem é desconhecido. Zero só existe para uma seleção vazia numa base com registros.
    const value =
      !sourceAllocations || missingValues ? null : (bucket?.amount ?? 0) / 100;
    const eligible =
      period === "ENCERRADO" &&
      sourceAllocations > 0 &&
      value != null &&
      companiesWithoutRecords.length === 0;
    const reasons: string[] = [];
    if (period !== "ENCERRADO") reasons.push(monthPeriodNames[period]);
    if (!sourceAllocations) reasons.push("Sem registros na base disponível");
    else if (companiesWithoutRecords.length)
      reasons.push(
        `Sem registros na origem para: ${companiesWithoutRecords.map((id) => data.empresas.find((company) => company.id === id)?.nome ?? `Empresa ${id}`).join(", ")}`,
      );
    if (missingValues)
      reasons.push(
        `${missingValues} rateio(s) selecionado(s) sem valor nesta base`,
      );
    months.push({
      month,
      period,
      fullRange,
      sourceAllocations,
      sourceCompanies: companyIds.size,
      companiesWithoutRecords,
      selectedAllocations: bucket?.allocations ?? 0,
      entries: bucket?.entries.size ?? 0,
      value,
      missingValues,
      eligible,
      reason:
        reasons.join(" · ") ||
        "Usado: mês encerrado com registros; cobertura não confirmada",
    });
    if (month === end.slice(0, 7)) break;
    month = nextMonth(month);
  }
  const eligible = months.filter((month) => month.eligible);
  const total = eligible.reduce(
    (sum, month) => add(sum, cents(month.value!)),
    0,
  );
  const extreme = (highest: boolean) => {
    if (!eligible.length) return null;
    let value = cents(eligible[0].value!);
    for (const month of eligible)
      value = highest
        ? Math.max(value, cents(month.value!))
        : Math.min(value, cents(month.value!));
    return {
      value: value / 100,
      months: eligible
        .filter((month) => cents(month.value!) === value)
        .map((month) => month.month),
    };
  };
  return {
    start,
    end,
    today,
    basis,
    companyCount: companies.size,
    months,
    eligibleCount: eligible.length,
    averageClosed: eligible.length ? total / 100 / eligible.length : null,
    best: extreme(true),
    worst: extreme(false),
    latestClosedMonth:
      months.filter((month) => month.period === "ENCERRADO").at(-1)?.month ??
      null,
  };
}

function validatePart(
  part: RevenuePart,
  companies: Set<number>,
  seen: Set<string>,
  start: string,
  end: string,
) {
  date(part.data);
  const key = `${part.empresaId}:${part.chave}`;
  if (
    !companies.has(part.empresaId) ||
    !Number.isSafeInteger(part.empresaId) ||
    !Number.isSafeInteger(part.id)
  )
    throw new Error(
      "Os comparativos receberam dados fora do escopo de empresas.",
    );
  if (!part.chave || seen.has(key))
    throw new Error(
      "Há rateios repetidos nos comparativos. Atualize a página.",
    );
  if (part.data < start || part.data > end)
    throw new Error(
      "Há receitas fora do intervalo informado. Atualize a página.",
    );
  if (
    typeof part.operacional !== "boolean" ||
    typeof part.ajusteSemVinculo !== "boolean" ||
    (part.ajusteSemVinculo && part.operacional) ||
    !["SERVICOS", "PRODUTOS", "OUTRAS", "NAO_CLASSIFICADA"].includes(part.grupo)
  )
    throw new Error(
      "A classificação dos dados mensais é incompatível com esta versão.",
    );
  seen.add(key);
}

export function revenueMonthChange(
  result: RevenueMonthlyResult,
  target: string | null,
) {
  const current = result.months.find((month) => month.month === target) ?? null;
  const previousKey = current ? nextMonth(current.month, -1) : null;
  const previous =
    result.months.find((month) => month.month === previousKey) ?? null;
  const empty = {
    current: current?.month ?? null,
    previous: previousKey,
    delta: null,
    percent: null,
  };
  if (!current)
    return {
      ...empty,
      reason: "Nenhum mês encerrado e inteiro no filtro para comparar.",
    };
  if (!current.eligible)
    return { ...empty, reason: `Mês selecionado: ${current.reason}.` };
  if (!previous)
    return {
      ...empty,
      reason:
        "O mês anterior está fora do intervalo. Amplie o filtro para compará-lo.",
    };
  if (!previous.eligible)
    return {
      ...empty,
      reason: `Mês anterior: ${previous.reason}. Não substituímos esse mês por outro mais antigo.`,
    };
  const currentCents = cents(current.value!),
    previousCents = cents(previous.value!);
  const difference = currentCents - previousCents;
  if (!Number.isSafeInteger(difference))
    return {
      ...empty,
      reason: "A diferença excede a precisão disponível para a comparação.",
    };
  const delta = difference / 100;
  return {
    current: current.month,
    previous: previous.month,
    delta,
    percent:
      previousCents > 0
        ? ((currentCents - previousCents) / previousCents) * 100
        : null,
    reason:
      previousCents > 0
        ? "Comparação entre meses consecutivos encerrados, com registros disponíveis e sem confirmação de cobertura."
        : "O mês anterior tem valor zero ou negativo. A diferença em reais está disponível; o percentual não tem base positiva.",
  };
}

export function revenueMonthlyComparisonCsv(
  result: RevenueMonthlyResult,
  context: {
    criterion: string;
    companies: string;
    situation: string;
    basis: string;
    groups: string;
    categories: string;
  },
): (string | number)[][] {
  const money = (value: number | null) =>
    value == null ? "Indisponível" : value.toFixed(2).replace(".", ",");
  return [
    [
      "Critério",
      "Empresas no escopo",
      "Início",
      "Fim",
      "Data de referência do servidor",
      "Situação",
      "Base",
      "Grupos",
      "Categorias",
      "Mês",
      "Estado do mês",
      "Cobertura",
      "Empresas com registros",
      "Empresas sem registros (IDs)",
      "Rateios na origem",
      "Lançamentos selecionados",
      "Valor disponível selecionado",
      "Usado na média/melhor/menor",
      "Critério de inclusão/exclusão",
      "Mês anterior",
      "Diferença em reais",
      "Variação %",
    ],
    ...result.months.map((month) => {
      const change = revenueMonthChange(result, month.month);
      return [
        context.criterion,
        context.companies,
        result.start,
        result.end,
        result.today,
        context.situation,
        context.basis,
        context.groups,
        context.categories,
        month.month,
        monthPeriodNames[month.period],
        "Não confirmada por este relatório",
        `${month.sourceCompanies}/${result.companyCount}`,
        month.companiesWithoutRecords.join(" | "),
        month.sourceAllocations,
        month.entries,
        money(month.value),
        month.eligible ? "Sim" : "Não",
        month.reason,
        change.previous ?? "",
        money(change.delta),
        change.percent == null
          ? "Indisponível"
          : change.percent.toFixed(4).replace(".", ","),
      ];
    }),
  ];
}
