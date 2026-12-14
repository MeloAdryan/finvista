import type {
  RevenueAnalysis,
  RevenueGroup,
  RevenuePart,
} from "./revenueAnalysisService";
import type {
  ReconciliationBasis,
  ReconciliationSelection,
} from "./revenueReconciliation";

export type AbcClass = "A" | "B" | "C";
export interface RevenueAbcRow {
  key: string;
  companyId: number;
  company: string;
  category: string;
  group: RevenueGroup;
  amount: number | null;
  entries: number;
  allocations: number;
  missingValues: number;
  position: number | null;
  abcClass: AbcClass | null;
  share: number | null;
  cumulative: number | null;
  reason: string;
  parts: readonly RevenuePart[];
}
export interface RevenueAbcResult {
  basis: ReconciliationBasis;
  status: "DISPONIVEL" | "SEM_BASE_POSITIVA" | "INCOMPLETA" | "SEM_REGISTROS";
  total: number | null;
  positiveBase: number | null;
  negativeTotal: number | null;
  positiveCount: number | null;
  zeroCount: number;
  negativeCount: number;
  topFive: {
    count: number | null;
    amount: number | null;
    share: number | null;
    cutoffTie: boolean;
  };
  classes: {
    abcClass: AbcClass;
    count: number | null;
    amount: number | null;
    share: number | null;
  }[];
  rows: RevenueAbcRow[];
  selectedAllocations: number;
  selectedEntries: number;
  missingValues: number;
  missingCompanies: { id: number; name: string }[];
}
const groupKeys: RevenueGroup[] = [
  "SERVICOS",
  "PRODUTOS",
  "OUTRAS",
  "NAO_CLASSIFICADA",
];
export const abcGroupNames: Record<RevenueGroup, string> = {
  SERVICOS: "Serviços",
  PRODUTOS: "Produtos",
  OUTRAS: "Outras receitas",
  NAO_CLASSIFICADA: "A classificar",
};
const canonical = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const categoryName = (value: string) =>
  value?.normalize("NFKC").trim().replace(/\s+/gu, " ") || "Sem categoria";
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value))
    throw new Error("Data inválida no ranking de receitas.");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  )
    throw new Error("Data inválida no ranking de receitas.");
  return value;
}
function cents(value: number) {
  const amount = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(amount))
    throw new Error("Valor financeiro fora da precisão do ranking.");
  return amount;
}
function add(a: number, b: number) {
  const amount = a + b;
  if (!Number.isSafeInteger(amount))
    throw new Error("Total financeiro fora da precisão do ranking.");
  return amount;
}

export function buildRevenueAbc(
  data: Pick<RevenueAnalysis, "partes" | "filtro" | "intervalo" | "empresas">,
  selection: ReconciliationSelection = {},
  basis: ReconciliationBasis = "CRITERIO",
): RevenueAbcResult {
  const start = validDate(data.intervalo.inicio),
    end = validDate(data.intervalo.fim);
  if (end < start)
    throw new Error("Intervalo invertido no ranking de receitas.");
  if (basis === "LIQUIDO" && data.filtro.criterio === "COMPETENCIA")
    throw new Error("Competência não informa líquido financeiro.");
  const companies = new Map(
    data.empresas.map((company) => [company.id, company.nome]),
  );
  if (!companies.size)
    throw new Error("Empresas do ranking não estão disponíveis.");
  if (
    data.empresas.some(
      (company) =>
        !Number.isSafeInteger(company.id) ||
        typeof company.nome !== "string" ||
        !company.nome.trim(),
    )
  )
    throw new Error("Identificação das empresas do ranking está incompleta.");
  const selectedGroups =
    selection.groups === undefined ? null : new Set(selection.groups);
  const selectedCategories =
    selection.categories === undefined ? null : new Set(selection.categories);
  const seen = new Set<string>(),
    observedCompanies = new Set<number>(),
    entryIds = new Set<string>();
  const categoryGroups = new Map<string, RevenueGroup>();
  const buckets = new Map<
    string,
    {
      companyId: number;
      company: string;
      category: string;
      group: RevenueGroup;
      amount: number;
      missing: number;
      entries: Set<string>;
      parts: RevenuePart[];
    }
  >();
  let selectedAllocations = 0,
    missingValues = 0;
  for (const part of data.partes) {
    const key = `${part.empresaId}:${part.chave}`;
    if (
      !companies.has(part.empresaId) ||
      !Number.isSafeInteger(part.empresaId) ||
      !Number.isSafeInteger(part.id)
    )
      throw new Error("O ranking recebeu dados fora do escopo de empresas.");
    if (!part.chave || seen.has(key))
      throw new Error("Há rateios repetidos no ranking. Atualize a página.");
    if (
      typeof part.operacional !== "boolean" ||
      typeof part.ajusteSemVinculo !== "boolean" ||
      !groupKeys.includes(part.grupo) ||
      (part.ajusteSemVinculo && part.operacional) ||
      (part.categoria != null && typeof part.categoria !== "string")
    )
      throw new Error("Classificação de receitas incompatível com o ranking.");
    validDate(part.data);
    if (part.data < start || part.data > end)
      throw new Error("Há lançamentos fora do intervalo do ranking.");
    seen.add(key);
    observedCompanies.add(part.empresaId);
    const raw = basis === "LIQUIDO" ? part.liquido : part.valor;
    if (raw != null) cents(raw);
    if (!part.operacional) continue;
    const category = categoryName(part.categoria),
      categoryKey = JSON.stringify([part.empresaId, canonical(category)]);
    const knownGroup = categoryGroups.get(categoryKey);
    if (knownGroup !== undefined && knownGroup !== part.grupo)
      throw new Error(
        "A mesma categoria possui grupos conflitantes na empresa. Recarregue a classificação.",
      );
    categoryGroups.set(categoryKey, part.grupo);
    if (
      (selectedGroups && !selectedGroups.has(part.grupo)) ||
      (selectedCategories && !selectedCategories.has(part.categoria))
    )
      continue;
    const bucket = buckets.get(categoryKey) ?? {
      companyId: part.empresaId,
      company: companies.get(part.empresaId)!,
      category,
      group: part.grupo,
      amount: 0,
      missing: 0,
      entries: new Set<string>(),
      parts: [],
    };
    if (raw == null) {
      bucket.missing++;
      missingValues++;
    } else bucket.amount = add(bucket.amount, cents(raw));
    bucket.parts.push(part);
    bucket.entries.add(`${part.empresaId}:${part.id}`);
    entryIds.add(`${part.empresaId}:${part.id}`);
    selectedAllocations++;
    buckets.set(categoryKey, bucket);
  }
  const rows: RevenueAbcRow[] = [...buckets.entries()].map(([key, bucket]) => ({
    key,
    companyId: bucket.companyId,
    company: bucket.company,
    category: bucket.category,
    group: bucket.group,
    amount: bucket.missing ? null : bucket.amount / 100,
    entries: bucket.entries.size,
    allocations: bucket.parts.length,
    missingValues: bucket.missing,
    position: null,
    abcClass: null,
    share: null,
    cumulative: null,
    reason: bucket.missing
      ? `${bucket.missing} rateio(s) sem valor nesta base`
      : "",
    parts: bucket.parts,
  }));
  const byName = (a: RevenueAbcRow, b: RevenueAbcRow) =>
    a.companyId - b.companyId ||
    canonical(a.category).localeCompare(canonical(b.category), "pt-BR") ||
    a.key.localeCompare(b.key);
  const missingCompanies = [...companies]
    .filter(([id]) => !observedCompanies.has(id))
    .map(([id, name]) => ({ id, name }));
  const zeroCount = rows.filter((row) => row.amount === 0).length;
  const negativeCount = rows.filter(
    (row) => row.amount != null && row.amount < 0,
  ).length;
  if (missingValues || data.partes.length === 0) {
    rows.sort(byName);
    rows.forEach((row) => {
      if (!row.reason)
        row.reason =
          "Sem posição/classe: a base selecionada possui valores indisponíveis";
    });
    return {
      basis,
      status: missingValues ? "INCOMPLETA" : "SEM_REGISTROS",
      total: null,
      positiveBase: null,
      negativeTotal: null,
      positiveCount: null,
      zeroCount,
      negativeCount,
      topFive: { count: null, amount: null, share: null, cutoffTie: false },
      classes: (["A", "B", "C"] as AbcClass[]).map((abcClass) => ({
        abcClass,
        count: null,
        amount: null,
        share: null,
      })),
      rows,
      selectedAllocations,
      selectedEntries: entryIds.size,
      missingValues,
      missingCompanies,
    };
  }
  rows.sort((a, b) => cents(b.amount!) - cents(a.amount!) || byName(a, b));
  const positive = rows.filter((row) => row.amount! > 0);
  const positiveCents = positive.reduce(
    (sum, row) => add(sum, cents(row.amount!)),
    0,
  );
  const total = rows.reduce((sum, row) => add(sum, cents(row.amount!)), 0);
  const negative = rows
    .filter((row) => row.amount! < 0)
    .reduce((sum, row) => add(sum, cents(row.amount!)), 0);
  let cumulative = 0;
  for (let i = 0; i < positive.length; ) {
    let next = i + 1;
    while (
      next < positive.length &&
      cents(positive[next].amount!) === cents(positive[i].amount!)
    )
      next++;
    // O item/coorte que cruza o limite permanece na classe iniciada antes dele. Empates não são separados.
    const abcClass: AbcClass =
      BigInt(cumulative) * 100n < BigInt(positiveCents) * 80n
        ? "A"
        : BigInt(cumulative) * 100n < BigInt(positiveCents) * 95n
          ? "B"
          : "C";
    for (let index = i; index < next; index++) {
      const row = positive[index];
      cumulative = add(cumulative, cents(row.amount!));
      row.position = i + 1;
      row.abcClass = abcClass;
      row.share = (cents(row.amount!) / positiveCents) * 100;
      row.cumulative = (cumulative / positiveCents) * 100;
      row.reason =
        "Saldo positivo da categoria após os ajustes da base escolhida";
    }
    i = next;
  }
  rows
    .filter((row) => row.amount! <= 0)
    .forEach((row) => {
      row.reason =
        row.amount === 0
          ? "Saldo zero: fora da base positiva da ABC"
          : "Saldo negativo: preservado no total, fora da base positiva da ABC";
    });
  const topFiveCents = positive
    .slice(0, 5)
    .reduce((sum, row) => add(sum, cents(row.amount!)), 0);
  const classes = (["A", "B", "C"] as AbcClass[]).map((abcClass) => {
    const members = positive.filter((row) => row.abcClass === abcClass);
    const value = members.reduce((sum, row) => add(sum, cents(row.amount!)), 0);
    return {
      abcClass,
      count: members.length,
      amount: value / 100,
      share: positiveCents > 0 ? (value / positiveCents) * 100 : null,
    };
  });
  return {
    basis,
    status: positiveCents > 0 ? "DISPONIVEL" : "SEM_BASE_POSITIVA",
    total: total / 100,
    positiveBase: positiveCents / 100,
    negativeTotal: negative / 100,
    positiveCount: positive.length,
    zeroCount,
    negativeCount,
    topFive: {
      count: Math.min(5, positive.length),
      amount: topFiveCents / 100,
      share: positiveCents > 0 ? (topFiveCents / positiveCents) * 100 : null,
      cutoffTie:
        positive.length > 5 &&
        cents(positive[4].amount!) === cents(positive[5].amount!),
    },
    classes,
    rows,
    selectedAllocations,
    selectedEntries: entryIds.size,
    missingValues,
    missingCompanies,
  };
}

export interface RevenueAbcCsvContext {
  criterion: string;
  start: string;
  end: string;
  companies: string;
  situation: string;
  basis: string;
  groups: string;
  categories: string;
}
const csvMoney = (value: number | null) =>
  value == null || !Number.isFinite(value)
    ? "Indisponível"
    : value.toFixed(2).replace(".", ",");
const csvPercent = (value: number | null) =>
  value == null ? "Indisponível" : value.toFixed(4).replace(".", ",");
const contextCells = (context: RevenueAbcCsvContext) => [
  context.criterion,
  context.start,
  context.end,
  context.companies,
  context.situation,
  context.basis,
  context.groups,
  context.categories,
];
export function revenueAbcCsv(
  result: RevenueAbcResult,
  context: RevenueAbcCsvContext,
): (string | number)[][] {
  return [
    [
      "Critério",
      "Início",
      "Fim",
      "Empresas no escopo",
      "Situação",
      "Base",
      "Grupos",
      "Categorias",
      "Estado da ABC",
      "Posição",
      "Empresa ID",
      "Empresa",
      "Categoria",
      "Grupo da categoria",
      "Valor selecionado",
      "Classe",
      "% da base positiva",
      "% acumulado positivo",
      "Lançamentos distintos na categoria",
      "Rateios",
      "Motivo/critério",
    ],
    ...result.rows.map((row) => [
      ...contextCells(context),
      result.status,
      row.position ?? "Sem posição",
      row.companyId,
      row.company,
      row.category,
      abcGroupNames[row.group],
      csvMoney(row.amount),
      row.abcClass ?? "Sem classe",
      csvPercent(row.share),
      csvPercent(row.cumulative),
      row.entries,
      row.allocations,
      row.reason,
    ]),
  ];
}
export function revenueAbcDetailCsv(
  row: RevenueAbcRow,
  context: RevenueAbcCsvContext,
  basis: ReconciliationBasis,
): (string | number)[][] {
  return [
    [
      "Critério",
      "Início",
      "Fim",
      "Empresas no escopo",
      "Situação",
      "Base",
      "Grupos",
      "Categorias",
      "Empresa ID",
      "Empresa",
      "Categoria",
      "Grupo da categoria",
      "Data",
      "Lançamento ID",
      "Movimento ID",
      "Documento",
      "Descrição",
      "Centro",
      "Valor do critério",
      "Ajuste atribuído",
      "Líquido financeiro",
      "Valor usado no ranking",
    ],
    ...row.parts.map((part) => [
      ...contextCells(context),
      row.companyId,
      row.company,
      row.category,
      abcGroupNames[row.group],
      part.data,
      part.id,
      part.movimento ?? "",
      part.documento ?? "",
      part.descricao,
      part.centro,
      csvMoney(part.valor),
      csvMoney(part.ajuste),
      csvMoney(part.liquido),
      csvMoney(basis === "LIQUIDO" ? part.liquido : part.valor),
    ]),
  ];
}
