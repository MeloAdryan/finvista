import { useMemo, useState } from "react";
import { exportarCSV } from "../services/dashboardAnalysisService";
import { criterionNames } from "../services/financialViewService";
import {
  revenueGroups,
  type RevenueAnalysis,
} from "../services/revenueAnalysisService";
import type {
  ReconciliationBasis,
  ReconciliationSelection,
} from "../services/revenueReconciliation";
import {
  buildRevenueMonthlyComparison,
  monthPeriodNames,
  revenueMonthChange,
  revenueMonthlyComparisonCsv,
} from "../services/revenueMonthlyComparison";
import "../styles/revenue-monthly-comparison.css";

const money = (value: number | null) =>
  value == null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const formatter = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthName = (month: string | null) =>
  month
    ? formatter.format(new Date(`${month}-01T12:00:00Z`))
    : "Sem mês comparável";
const names = (months: string[] | undefined) =>
  !months?.length
    ? "Sem base comparável"
    : `${months.slice(0, 3).map(monthName).join(", ")}${months.length > 3 ? ` e mais ${months.length - 3}` : ""}${months.length > 1 ? " · empate" : ""}`;
const situationNames: Record<string, string> = {
  TODAS: "Todas",
  PAGAS: "Quitadas",
  ABERTAS: "Em aberto",
  VENCIDAS: "Vencidas e em aberto hoje",
  PARCIAIS: "Parcialmente pagas",
};

export default function RevenueMonthlyComparison({
  data,
  selection,
}: {
  data: RevenueAnalysis;
  selection: ReconciliationSelection;
}) {
  const criterion = data.filtro.criterio;
  const situation =
    (data.filtro.situacoes ?? [data.filtro.situacao])
      .map((value) =>
        value === "PAGAS" &&
        (criterion === "BAIXA" || criterion === "BAIXA_EXTRATO")
          ? "Com baixa conferida"
          : (situationNames[value] ?? value),
      )
      .join(", ") || "Nenhuma";
  const [basis, setBasis] = useState<ReconciliationBasis>("CRITERIO");
  const [chosenMonth, setChosenMonth] = useState("");
  const [page, setPage] = useState(0);
  const { groups, categories } = selection;
  const computed = useMemo(() => {
    try {
      return {
        result: buildRevenueMonthlyComparison(
          data,
          { groups, categories },
          basis,
        ),
        error: "",
      };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error
            ? error.message
            : "Não foi possível comparar os meses.",
      };
    }
  }, [data, groups, categories, basis]);
  const { result, error } = computed;
  const closed =
    result?.months.filter((month) => month.period === "ENCERRADO") ?? [];
  const target =
    closed.find((month) => month.month === chosenMonth)?.month ??
    result?.latestClosedMonth ??
    null;
  const change = result ? revenueMonthChange(result, target) : null;
  const basisName =
    basis === "LIQUIDO"
      ? "Líquido financeiro"
      : criterion === "BAIXA_EXTRATO"
        ? "Valor do extrato"
        : "Principal / valor do critério";
  const pages = Math.max(1, Math.ceil((result?.months.length ?? 0) / 12));
  const currentPage = Math.min(page, pages - 1);
  function exportMonths() {
    if (!result) return;
    exportarCSV(
      "finvista-comparativos-mensais-receitas.csv",
      revenueMonthlyComparisonCsv(result, {
        criterion: criterionNames[criterion],
        companies: data.empresas
          .map((company) => `${company.nome} (#${company.id})`)
          .join(" | "),
        situation,
        basis: basisName,
        groups: groups
          ? groups
              .map(
                (group) => revenueGroups[group as keyof typeof revenueGroups],
              )
              .join(" | ") || "Nenhum grupo"
          : "Todos os grupos",
        categories: categories
          ? categories.join(" | ") || "Nenhuma categoria"
          : "Todas as categorias",
      }),
    );
  }
  return (
    <section
      className="rev-card rev-monthly"
      aria-labelledby="rev-monthly-title"
    >
      <header className="rev-monthly-header">
        <div>
          <h2 id="rev-monthly-title">Comparativos mensais</h2>
          <p>
            Meses encerrados e inteiros no filtro, a partir das receitas
            operacionais disponíveis.
          </p>
        </div>
        <div className="rev-actions">
          <label>
            Base dos comparativos
            <select
              value={basis}
              onChange={(event) =>
                setBasis(event.target.value as ReconciliationBasis)
              }
            >
              <option value="CRITERIO">
                {criterion === "BAIXA_EXTRATO"
                  ? "Valor do extrato"
                  : "Principal / valor do critério"}
              </option>
              {criterion !== "COMPETENCIA" && (
                <option value="LIQUIDO">Líquido financeiro</option>
              )}
            </select>
          </label>
          <button type="button" disabled={!result} onClick={exportMonths}>
            CSV dos meses
          </button>
        </div>
      </header>
      <p className="rev-meta">
        {criterionNames[criterion]} · {basisName} · Situação: {situation} ·{" "}
        {data.empresas.length === 1
          ? data.empresas[0].nome
          : `${data.empresas.length} empresas no escopo`}{" "}
        · Grupos:{" "}
        {groups
          ? groups
              .map(
                (group) => revenueGroups[group as keyof typeof revenueGroups],
              )
              .join(", ") || "Nenhum"
          : "Todos"}{" "}
        · Categorias:{" "}
        {categories ? categories.join(", ") || "Nenhuma" : "Todas"}.
      </p>
      {result && (
        <p className="rev-meta">
          Intervalo: {result.start.split("-").reverse().join("/")} a{" "}
          {result.end.split("-").reverse().join("/")}.
        </p>
      )}
      <p className="rev-notice">
        Um mês encerrado no calendário não comprova importação completa. Este
        relatório não confirma a cobertura mensal: os indicadores abaixo usam
        somente os registros disponíveis. Meses sem registros não viram receita
        zero nas comparações.
      </p>
      {criterion !== "BAIXA" && criterion !== "BAIXA_EXTRATO" && (
        <p className="rev-meta">
          Este critério não representa necessariamente recebimentos realizados.
          Use Baixa — API ou Baixa — extrato para analisar os recebimentos.
        </p>
      )}
      {error && (
        <p className="rev-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <>
          <div className="rev-monthly-kpis">
            <article>
              <h3>Média dos meses encerrados com registros</h3>
              <strong>{money(result.averageClosed)}</strong>
              <p>
                {result.eligibleCount} mês(es) usados, sem proporcionalizar
                meses parciais.
              </p>
            </article>
            <article>
              <h3>Melhor mês da base disponível</h3>
              <strong>{money(result.best?.value ?? null)}</strong>
              <p>{names(result.best?.months)}</p>
            </article>
            <article>
              <h3>Menor mês da base disponível</h3>
              <strong>{money(result.worst?.value ?? null)}</strong>
              <p>{names(result.worst?.months)}</p>
            </article>
            <article>
              <h3>Variação mensal</h3>
              <strong>
                {change?.percent == null
                  ? "—"
                  : `${change.percent > 0 ? "+" : ""}${change.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
              </strong>
              <p>
                {monthName(change?.current ?? null)} contra{" "}
                {monthName(change?.previous ?? null)}
                {change?.delta != null
                  ? ` · diferença: ${money(change.delta)}`
                  : ""}
                .
              </p>
            </article>
          </div>
          <div className="rev-monthly-selection">
            <label>
              Mês para comparar com o anterior
              <select
                value={target ?? ""}
                disabled={!closed.length}
                onChange={(event) => setChosenMonth(event.target.value)}
              >
                {!closed.length && (
                  <option value="">
                    Sem mês encerrado e inteiro no filtro
                  </option>
                )}
                {closed.map((month) => (
                  <option key={month.month} value={month.month}>
                    {monthName(month.month)}
                    {month.eligible ? "" : " · sem base comparável"}
                  </option>
                ))}
              </select>
            </label>
            <p className="rev-meta" role="status">
              {change?.reason}
            </p>
          </div>
          <p className="rev-meta">
            A média do intervalo nos cartões acima distribui o valor registrado
            por todos os meses do filtro. Esta média usa apenas os{" "}
            {result.eligibleCount} meses encerrados, inteiros no filtro, com
            registros na origem para todas as empresas do escopo e valores
            disponíveis na seleção. Elas podem ser diferentes.
          </p>
          <details>
            <summary>Ver meses considerados e critérios</summary>
            <p className="rev-meta">
              Sem registros na origem = valor desconhecido para comparar. Com
              registros na origem e nenhuma receita operacional na seleção =
              zero na base disponível. Nenhuma dessas situações confirma
              completude da importação.
            </p>
            <p className="rev-meta">
              Deslize a tabela para consultar todas as colunas. O CSV inclui o
              intervalo inteiro.
            </p>
            <div
              className="rev-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Meses usados nos comparativos, com rolagem horizontal quando necessária"
            >
              <table>
                <caption>
                  Data de referência do servidor:{" "}
                  {result.today.split("-").reverse().join("/")} · Cobertura
                  mensal não confirmada por este relatório.
                </caption>
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th>Estado</th>
                    <th>Empresas com registros</th>
                    <th>Rateios na origem</th>
                    <th>Lançamentos selecionados</th>
                    <th>Valor disponível selecionado</th>
                    <th>Uso nos indicadores</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {result.months
                    .slice(currentPage * 12, currentPage * 12 + 12)
                    .map((month) => (
                      <tr key={month.month}>
                        <th scope="row">{monthName(month.month)}</th>
                        <td>
                          {monthPeriodNames[month.period]}
                          {!month.fullRange && month.period !== "PARCIAL" && (
                            <small>Recorte parcial no filtro</small>
                          )}
                        </td>
                        <td>
                          {month.sourceCompanies}/{result.companyCount}
                        </td>
                        <td>{month.sourceAllocations}</td>
                        <td>{month.entries}</td>
                        <td>{money(month.value)}</td>
                        <td>{month.eligible ? "Usado" : "Fora do cálculo"}</td>
                        <td>{month.reason}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="rev-pagination">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Anterior
              </button>
              <span>
                Página {currentPage + 1} de {pages}
              </span>
              <button
                type="button"
                disabled={currentPage + 1 === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Próxima
              </button>
            </div>
            <ul>
              <li>
                Melhor, menor e média usam a mesma base de meses elegíveis.
                Empates são identificados. Um zero observado na seleção
                participa do cálculo; ausência de registros na origem não
                participa.
              </li>
              <li>
                O mês atual, inclusive no seu último dia, meses futuros e meses
                cortados pelo filtro não entram na média de meses encerrados nem
                na escolha do melhor/menor mês.
              </li>
              <li>
                A variação usa sempre o mês imediatamente anterior, dentro do
                intervalo e também elegível. Um mês sem dados não é substituído
                por outro mais antigo.
              </li>
              <li>
                Variação = (valor atual − anterior) ÷ anterior × 100. Com
                anterior zero ou negativo, mostramos a diferença em reais e
                deixamos o percentual indisponível.
              </li>
              <li>
                As datas de cada baixa são preservadas. Rateios não multiplicam
                o valor nem a contagem por lançamento; os IDs são qualificados
                pela empresa na consolidação.
              </li>
              <li>
                Os filtros de grupos e categorias afetam todos estes
                indicadores. A classificação “A classificar” continua
                operacional quando assim definida pela regra do servidor.
              </li>
              <li>
                No consolidado, meses sem registros de alguma empresa do escopo
                ficam fora dos indicadores. O valor disponível parcial pode
                aparecer na tabela, mas não é tratado como total completo dessas
                empresas.
              </li>
              <li>
                Principal e líquido financeiro são bases diferentes. Competência
                não informa líquido; extrato não decompõe principal. Estes
                indicadores não representam faturamento fiscal ou lucro.
              </li>
              <li>
                A conferência da sincronização por mês de vencimento não é usada
                como prova de cobertura destes comparativos, que também podem
                estar por baixa ou competência.
              </li>
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
