import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { exportarCSV } from "../services/dashboardAnalysisService";
import { criterionNames } from "../services/financialViewService";
import type { RevenueAnalysis } from "../services/revenueAnalysisService";
import type {
  ReconciliationBasis,
  ReconciliationSelection,
} from "../services/revenueReconciliation";
import {
  abcGroupNames,
  buildRevenueAbc,
  revenueAbcCsv,
  revenueAbcDetailCsv,
  type AbcClass,
  type RevenueAbcCsvContext,
} from "../services/revenueAbc";
import "../styles/revenue-abc.css";

const money = (value: number | null) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percent = (value: number | null) =>
  value == null
    ? "—"
    : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const fold = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const colors: Record<AbcClass, string> = {
  A: "#159baf",
  B: "#d9822b",
  C: "#8862c8",
};
const situationNames: Record<string, string> = {
  TODAS: "Todas",
  PAGAS: "Quitadas",
  ABERTAS: "Em aberto",
  VENCIDAS: "Vencidas e em aberto hoje",
  PARCIAIS: "Parcialmente pagas",
};

export default function RevenueAbc({
  data,
  selection,
}: {
  data: RevenueAnalysis;
  selection: ReconciliationSelection;
}) {
  const criterion = data.filtro.criterio;
  const [basis, setBasis] = useState<ReconciliationBasis>("CRITERIO");
  const [query, setQuery] = useState(""),
    [classFilter, setClassFilter] = useState("ALL"),
    [page, setPage] = useState(0);
  const [chosenKey, setChosenKey] = useState(""),
    [detailQuery, setDetailQuery] = useState(""),
    [detailPage, setDetailPage] = useState(0);
  const { groups, categories } = selection;
  const computed = useMemo(() => {
    try {
      return {
        result: buildRevenueAbc(data, { groups, categories }, basis),
        error: "",
      };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error
            ? error.message
            : "Não foi possível calcular o ranking.",
      };
    }
  }, [data, groups, categories, basis]);
  const { result, error } = computed;
  const selectedClass = result?.status === "INCOMPLETA" ? "ALL" : classFilter;
  const tableRows = (result?.rows ?? []).filter(
    (row) =>
      (selectedClass === "ALL" ||
        (selectedClass === "NONE"
          ? row.abcClass === null
          : row.abcClass === selectedClass)) &&
      fold(
        `${row.category} ${row.company} ${abcGroupNames[row.group]}`,
      ).includes(fold(query)),
  );
  const pages = Math.max(1, Math.ceil(tableRows.length / 12)),
    currentPage = Math.min(page, pages - 1);
  const chosen = result?.rows.find((row) => row.key === chosenKey) ?? null;
  const detailRows = useMemo(
    () =>
      chosen
        ? [...chosen.parts].sort(
            (a, b) =>
              a.data.localeCompare(b.data) || a.chave.localeCompare(b.chave),
          )
        : [],
    [chosen],
  );
  const filteredDetails = detailRows.filter((part) =>
    fold(`${part.descricao} ${part.documento ?? ""} ${part.centro}`).includes(
      fold(detailQuery),
    ),
  );
  const detailPages = Math.max(1, Math.ceil(filteredDetails.length / 12)),
    currentDetailPage = Math.min(detailPage, detailPages - 1);
  const basisName =
    basis === "LIQUIDO"
      ? "Líquido financeiro"
      : criterion === "BAIXA_EXTRATO"
        ? "Valor do extrato"
        : "Principal / valor do critério";
  const situation =
    (data.filtro.situacoes ?? [data.filtro.situacao])
      .map((value) =>
        value === "PAGAS" &&
        (criterion === "BAIXA" || criterion === "BAIXA_EXTRATO")
          ? "Com baixa conferida"
          : (situationNames[value] ?? value),
      )
      .join(", ") || "Nenhuma";
  const context: RevenueAbcCsvContext = {
    criterion: criterionNames[criterion],
    start: data.intervalo.inicio,
    end: data.intervalo.fim,
    companies: data.empresas
      .map((company) => `${company.nome} (#${company.id})`)
      .join(" | "),
    situation,
    basis: basisName,
    groups: groups
      ? groups
          .map((group) => abcGroupNames[group as keyof typeof abcGroupNames])
          .join(" | ") || "Nenhum grupo"
      : "Todos os grupos",
    categories: categories
      ? categories.join(" | ") || "Nenhuma categoria"
      : "Todas as categorias",
  };
  const positives =
    result?.status === "DISPONIVEL"
      ? result.rows.filter((row) => row.abcClass !== null)
      : [];
  const chart = positives
    .slice(0, 15)
    .map((row, index) => ({
      plot: index + 1,
      key: row.key,
      label:
        data.empresas.length > 1
          ? `${row.category} · ${row.company}`
          : row.category,
      amount: row.amount,
      cumulative: row.cumulative,
      abcClass: row.abcClass!,
    }));

  return (
    <section className="rev-card rev-abc" aria-labelledby="rev-abc-title">
      <header className="rev-abc-header">
        <div>
          <h2 id="rev-abc-title">Ranking e curva ABC das receitas</h2>
          <p>
            Categorias por empresa, com participação financeira e acesso aos
            lançamentos.
          </p>
        </div>
        <div className="rev-actions">
          <label>
            Base do ranking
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
          <button
            type="button"
            disabled={!result}
            onClick={() =>
              result &&
              exportarCSV(
                "finvista-ranking-abc-receitas.csv",
                revenueAbcCsv(result, context),
              )
            }
          >
            CSV do ranking
          </button>
        </div>
      </header>
      <p className="rev-meta">
        {criterionNames[criterion]} · {basisName} · Situação: {situation} ·{" "}
        {data.intervalo.inicio.split("-").reverse().join("/")} a{" "}
        {data.intervalo.fim.split("-").reverse().join("/")} ·{" "}
        {data.empresas.length === 1
          ? data.empresas[0].nome
          : `${data.empresas.length} empresas no escopo`}
        .
      </p>
      <p className="rev-meta">
        Grupos: {context.groups} · Categorias: {context.categories}. Os filtros
        da página recalculam a base; busca e classe abaixo filtram somente a
        tabela.
      </p>
      <p className="rev-notice">
        Nível de detalhe: categoria e empresa. A API atual não informa IDs de
        itens do catálogo. A classificação em Serviços ou Produtos é da
        categoria; não transforma descrições em serviços, produtos ou vendas
        individuais.
      </p>
      {error && (
        <p role="alert" className="rev-error">
          {error}
        </p>
      )}
      {result && (
        <>
          {result.missingCompanies.length > 0 &&
            result.status !== "SEM_REGISTROS" && (
              <p className="rev-notice">
                Sem registros neste recorte para:{" "}
                {result.missingCompanies
                  .map((company) => company.name)
                  .join(", ")}
                . O ranking representa somente os dados disponíveis das demais
                empresas, sem presumir receita zero para as ausentes.
              </p>
            )}
          {result.status === "SEM_REGISTROS" && (
            <p role="status" className="rev-notice">
              Sem registros de receita neste recorte. Não há base disponível
              para inferir valor zero, posições ou classes ABC.
            </p>
          )}
          {result.status === "INCOMPLETA" && (
            <p role="status" className="rev-notice">
              Há {result.missingValues} rateio(s) selecionado(s) sem valor nesta
              base. As categorias permanecem consultáveis, mas posições, classes
              e concentração ficam indisponíveis para não classificar uma soma
              parcial como completa.
            </p>
          )}
          {result.status === "SEM_BASE_POSITIVA" && (
            <p role="status" className="rev-notice">
              Não há categorias com saldo positivo nesta seleção. Zeros e
              negativos continuam na tabela; não criamos classes ou percentuais
              sem base positiva.
            </p>
          )}
          <div className="rev-abc-kpis">
            <article>
              <h3>Receita operacional selecionada</h3>
              <strong>{money(result.total)}</strong>
              <p>Saldos positivos, zeros e negativos, na base escolhida.</p>
            </article>
            <article>
              <h3>Base positiva da curva ABC</h3>
              <strong>{money(result.positiveBase)}</strong>
              <p>
                {result.positiveCount ?? "—"} categorias por empresa com saldo
                positivo.
              </p>
            </article>
            <article>
              <h3>Participação das cinco maiores</h3>
              <strong>{percent(result.topFive.share)}</strong>
              <p>
                {result.topFive.count ?? "—"} categorias ·{" "}
                {money(result.topFive.amount)} da base positiva disponível.
              </p>
            </article>
          </div>
          <p className="rev-meta">
            {result.selectedAllocations} rateios de {result.selectedEntries}{" "}
            lançamentos distintos selecionados. Somar contagens de categorias
            pode repetir um lançamento rateado entre elas; isso não é quantidade
            de vendas.
          </p>
          {result.status !== "INCOMPLETA" &&
            (result.negativeCount > 0 || result.zeroCount > 0) && (
              <p className="rev-meta">
                Fora das classes: {result.negativeCount} categorias com saldo
                negativo ({money(result.negativeTotal)}) e {result.zeroCount}{" "}
                com saldo zero. A base positiva pode superar a receita
                operacional selecionada, pois não inclui as categorias
                negativas.
              </p>
            )}
          {result.topFive.cutoffTie && (
            <p className="rev-meta">
              Há empate no corte das cinco maiores. A soma considera exatamente
              cinco categorias; escolher outro nome com o mesmo saldo não altera
              o percentual.
            </p>
          )}
          <div className="rev-abc-classes">
            {result.classes.map((group) => (
              <article
                key={group.abcClass}
                style={{ borderTopColor: colors[group.abcClass] }}
              >
                <h3>Classe {group.abcClass}</h3>
                <strong>{money(group.amount)}</strong>
                <p>
                  {group.count ?? "—"} categorias · {percent(group.share)} da
                  base positiva
                </p>
              </article>
            ))}
          </div>
          <p className="rev-meta">
            A: até atingir ou ultrapassar 80% acumulados. B: continua até
            atingir ou ultrapassar 95%. C: restante. O item que cruza o corte
            permanece na classe iniciada antes dele; empates ficam juntos e
            podem deixar classes vazias.
          </p>
          {result.status === "DISPONIVEL" && (
            <article>
              <h3>Pareto das categorias positivas</h3>
              <p className="rev-meta">
                Barras: saldo da categoria. Linha: percentual acumulado sobre
                toda a base positiva.
              </p>
              <div
                className="rev-abc-chart"
                role="img"
                aria-label="Gráfico de categorias ordenadas por receita positiva e percentual acumulado. Os valores completos estão na tabela abaixo."
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chart}
                    margin={{ top: 15, right: 10, bottom: 8, left: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      dataKey="plot"
                      type="category"
                      interval="preserveStartEnd"
                      height={32}
                      tickMargin={8}
                      tickFormatter={(value) => `#${value}`}
                    />
                    <YAxis
                      yAxisId="money"
                      tickFormatter={(value) =>
                        Number(value).toLocaleString("pt-BR", {
                          notation: "compact",
                        })
                      }
                    />
                    <YAxis
                      yAxisId="percent"
                      orientation="right"
                      domain={[0, 100]}
                      tickFormatter={(value) => `${value}%`}
                    />
                    <Tooltip
                      labelFormatter={(value) => chart.find((row) => String(row.plot) === String(value))?.label ?? String(value)}
                      formatter={(value, name) =>
                        name === "Acumulado"
                          ? percent(value == null ? null : Number(value))
                          : money(value == null ? null : Number(value))
                      }
                    />
                    <ReferenceLine
                      yAxisId="percent"
                      y={80}
                      stroke="#d9822b"
                      strokeDasharray="5 5"
                    />
                    <ReferenceLine
                      yAxisId="percent"
                      y={95}
                      stroke="#8862c8"
                      strokeDasharray="3 3"
                    />
                    <Bar yAxisId="money" dataKey="amount" name="Saldo positivo">
                      {chart.map((row) => (
                        <Cell key={row.key} fill={colors[row.abcClass]} />
                      ))}
                    </Bar>
                    <Line
                      yAxisId="percent"
                      dataKey="cumulative"
                      name="Acumulado"
                      stroke="var(--rev-text)"
                      dot={false}
                      strokeWidth={2}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="rev-meta">Os números identificam as categorias na ordem do gráfico. Consulte os nomes completos abaixo ou no detalhe ao passar sobre as barras.</p>
              <details className="rev-abc-chart-key">
                <summary>Ver nomes das categorias do gráfico</summary>
                <ol>{chart.map((row) => <li key={row.key}><strong>#{row.plot}</strong> {row.label}</li>)}</ol>
              </details>
              {positives.length > 15 && (
                <p className="rev-meta">
                  O gráfico mostra as 15 maiores categorias. A linha pode não
                  chegar a 100%; tabela e CSV preservam todas as categorias.
                </p>
              )}
            </article>
          )}
          <section>
            <h3>Ranking das categorias registradas</h3>
            <div className="rev-actions">
              <label>
                Buscar na tabela
                <input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                  placeholder="Categoria, empresa ou grupo"
                />
              </label>
              <label>
                Classe na tabela
                <select
                  value={selectedClass}
                  disabled={result.status === "INCOMPLETA"}
                  onChange={(event) => {
                    setClassFilter(event.target.value);
                    setPage(0);
                  }}
                >
                  <option value="ALL">Todas</option>
                  <option value="A">A</option>
                  <option value="B">B</option>
                  <option value="C">C</option>
                  <option value="NONE">Sem classe</option>
                </select>
              </label>
            </div>
            <p className="rev-meta">
              A busca e a classe não recalculam a curva, a concentração nem o
              CSV do ranking. Cada linha representa uma categoria em uma
              empresa. No celular, deslize a tabela para ver as colunas e o
              botão de detalhes.
            </p>
            <div
              className="rev-table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Ranking ABC, com rolagem horizontal quando necessária"
            >
              <table>
                <thead>
                  <tr>
                    <th>Posição</th>
                    <th>Categoria / empresa</th>
                    <th>Grupo</th>
                    <th>Valor</th>
                    <th>Classe</th>
                    <th>% positivo</th>
                    <th>% acumulado</th>
                    <th>Lançamentos</th>
                    <th>Detalhes</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows
                    .slice(currentPage * 12, currentPage * 12 + 12)
                    .map((row) => (
                      <tr key={row.key}>
                        <td>{row.position ?? "—"}</td>
                        <th scope="row">
                          {row.category}
                          <small>{row.company}</small>
                        </th>
                        <td>{abcGroupNames[row.group]}</td>
                        <td>{money(row.amount)}</td>
                        <td>
                          {row.abcClass ? (
                            <span
                              className="rev-abc-pill"
                              style={{ borderColor: colors[row.abcClass] }}
                            >
                              {row.abcClass}
                            </span>
                          ) : (
                            <span title={row.reason}>Sem classe</span>
                          )}
                        </td>
                        <td>{percent(row.share)}</td>
                        <td>{percent(row.cumulative)}</td>
                        <td>{row.entries}</td>
                        <td>
                          <button
                            type="button"
                            aria-label={`Ver lançamentos de ${row.category}, ${row.company}`}
                            onClick={() => {
                              setChosenKey(row.key);
                              setDetailPage(0);
                              setDetailQuery("");
                            }}
                          >
                            Ver lançamentos
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!tableRows.length && (
              <p>Sem categorias para esta busca e classe.</p>
            )}
            <div className="rev-pagination">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Anterior
              </button>
              <span>
                Página {currentPage + 1} de {pages} · {tableRows.length}{" "}
                categorias
              </span>
              <button
                type="button"
                disabled={currentPage + 1 === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Próxima
              </button>
            </div>
          </section>
          {chosen && (
            <section
              className="rev-abc-detail"
              aria-labelledby="rev-abc-detail-title"
            >
              <header className="rev-abc-header">
                <div>
                  <h3 id="rev-abc-detail-title">
                    {chosen.category} · {chosen.company}
                  </h3>
                  <p>
                    {abcGroupNames[chosen.group]} · {chosen.entries} lançamentos
                    distintos · {chosen.allocations} rateios ·{" "}
                    {money(chosen.amount)}
                  </p>
                </div>
                <div className="rev-actions">
                  <button
                    type="button"
                    onClick={() =>
                      exportarCSV(
                        "finvista-categoria-lancamentos.csv",
                        revenueAbcDetailCsv(chosen, context, basis),
                      )
                    }
                  >
                    CSV dos lançamentos
                  </button>
                  <button type="button" onClick={() => setChosenKey("")}>
                    Fechar detalhes
                  </button>
                </div>
              </header>
              <p className="rev-meta">
                Detalhamento financeiro da categoria. Não identifica itens do
                catálogo nem quantidade vendida. A busca abaixo filtra somente a
                tabela; o CSV mantém todos os lançamentos desta categoria na
                seleção atual. Deslize a tabela para ver todas as colunas.
              </p>
              <label>
                Buscar nos lançamentos
                <input
                  value={detailQuery}
                  onChange={(event) => {
                    setDetailQuery(event.target.value);
                    setDetailPage(0);
                  }}
                  placeholder="Descrição, documento ou centro"
                />
              </label>
              <div
                className="rev-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Lançamentos da categoria selecionada"
              >
                <table>
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Lançamento / documento</th>
                      <th>Descrição</th>
                      <th>Centro</th>
                      <th>Valor usado</th>
                      <th>Ajuste atribuído</th>
                      <th>Líquido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDetails
                      .slice(
                        currentDetailPage * 12,
                        currentDetailPage * 12 + 12,
                      )
                      .map((part) => (
                        <tr key={part.chave}>
                          <td>{part.data.split("-").reverse().join("/")}</td>
                          <td>
                            #{part.id}
                            <small>{part.documento ?? "Sem documento"}</small>
                          </td>
                          <td>{part.descricao}</td>
                          <td>{part.centro}</td>
                          <td>
                            {money(
                              basis === "LIQUIDO" ? part.liquido : part.valor,
                            )}
                          </td>
                          <td>{money(part.ajuste)}</td>
                          <td>{money(part.liquido)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              {!filteredDetails.length && (
                <p>Sem lançamentos para esta busca.</p>
              )}
              <div className="rev-pagination">
                <button
                  type="button"
                  disabled={currentDetailPage === 0}
                  onClick={() => setDetailPage(currentDetailPage - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {currentDetailPage + 1} de {detailPages}
                </span>
                <button
                  type="button"
                  disabled={currentDetailPage + 1 === detailPages}
                  onClick={() => setDetailPage(currentDetailPage + 1)}
                >
                  Próxima
                </button>
              </div>
            </section>
          )}
          <details>
            <summary>Critérios do ranking e da curva ABC</summary>
            <ul>
              <li>
                Somamos somente receitas operacionais autorizadas pelo servidor,
                nas datas, situação, grupos e categorias aplicados. Não
                excluímos estornos ou devoluções pelo nome: o saldo assinado de
                cada categoria inclui seus valores negativos.
              </li>
              <li>
                O agrupamento é por empresa e nome da categoria. Espaços e
                maiúsculas/minúsculas são normalizados dentro da empresa; nomes
                de empresas diferentes e diferenças de acentuação não são
                fundidos. Categorias homônimas não são presumidas como o mesmo
                serviço.
              </li>
              <li>
                A ABC e o percentual das cinco maiores usam a soma dos saldos
                positivos das categorias, não o total assinado. Categorias com
                saldo zero ou negativo ficam sem classe e permanecem no total e
                na tabela.
              </li>
              <li>
                Ordenação: saldo decrescente. Empates têm a mesma posição e
                classe; a ordem de exibição usa empresa e nome para ser estável.
                A inclui a categoria ou grupo empatado que alcança/ultrapassa
                80%; B continua até alcançar/ultrapassar 95%; C recebe o
                restante. Os cortes são calculados em centavos, sem usar
                percentuais arredondados.
              </li>
              <li>
                Concentração das cinco maiores = soma das cinco maiores
                categorias positivas ÷ base positiva × 100. Com menos de cinco,
                usamos as existentes. Um empate no quinto lugar não muda o valor
                dessa soma.
              </li>
              <li>
                As contagens representam lançamentos financeiros distintos
                dentro de cada categoria, não vendas, atendimentos ou clientes.
                Um lançamento rateado entre categorias pode aparecer na contagem
                de mais de uma linha.
              </li>
              <li>
                A classificação Serviços/Produtos/Outras/A classificar é a
                configuração analítica da categoria. O detalhamento seguro
                disponível é o lançamento de origem, não uma identificação de
                item do catálogo.
              </li>
              <li>
                Principal/valor do critério e líquido financeiro são bases
                distintas. Os ajustes já atribuídos entram uma única vez no
                líquido. Competência não informa líquido, extrato não decompõe
                principal e vencimento não comprova recebimento.
              </li>
              <li>
                Resultados refletem registros disponíveis, não confirmam
                importação completa, faturamento fiscal ou lucro. A consolidação
                não elimina operações entre empresas. Classes ABC não medem
                margem ou rentabilidade.
              </li>
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
