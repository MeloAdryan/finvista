import { useContext, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import ChecklistFilter from "../components/ChecklistFilter";
import RevenueClassificationSettings from "../components/RevenueClassificationSettings";
import RevenueReconciliation from "../components/RevenueReconciliation";
import RevenueMonthlyComparison from "../components/RevenueMonthlyComparison";
import RevenueAbc from "../components/RevenueAbc";
import { FinancialViewContext } from "../contexts/financialViewContext";
import { criterionNames } from "../services/financialViewService";
import { exportarCSV } from "../services/dashboardAnalysisService";
import {
  getRevenueAnalysis,
  revenueGroups,
  revenueSummary,
  sumRevenue,
  type RevenueAnalysis,
  type RevenueGroup,
  type RevenuePart,
} from "../services/revenueAnalysisService";
import "../styles/revenues.css";
const brl = (value: number | null) =>
  value == null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const monthLabel = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  });
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const sections = [
  ["overview", "Visão geral"], ["reconciliation", "Conciliação"],
  ["monthly", "Comparativos"], ["abc", "Ranking ABC"],
  ["records", "Lançamentos"], ["classification", "Classificação"],
] as const;
type Section = (typeof sections)[number][0];
const colors: Record<RevenueGroup, string> = {
  SERVICOS: "#159baf",
  PRODUTOS: "#d9822b",
  OUTRAS: "#8862c8",
  NAO_CLASSIFICADA: "#8394a3",
};
export default function Revenues() {
  const filter = useContext(FinancialViewContext);
  const [section, setSection] = useState<Section>("overview");
  const [packet, setPacket] = useState<{
    key: string;
    data: RevenueAnalysis;
  } | null>(null);
  const [revision, setRevision] = useState(0),
    [error, setError] = useState("");
  const [groups, setGroups] = useState<string[] | undefined>(),
    [categories, setCategories] = useState<string[] | undefined>();
  const [draftGroups, setDraftGroups] = useState<string[] | undefined>(),
    [draftCategories, setDraftCategories] = useState<string[] | undefined>();
  const [search, setSearch] = useState(""),
    [tableKind, setTableKind] = useState("operacionais"),
    [page, setPage] = useState(0);
  const [notice, setNotice] = useState("");
  const reconciliationSelection = useMemo(
    () => ({ groups, categories }),
    [groups, categories],
  );
  const key = JSON.stringify([filter, revision]);
  const data = packet?.key === key ? packet.data : null;
  useEffect(() => {
    if (!filter) return;
    const abort = new AbortController();
    void getRevenueAnalysis(filter, abort.signal)
      .then((value) => {
        if (!abort.signal.aborted) {
          setPacket({ key, data: value });
          setError("");
          setPage(0);
        }
      })
      .catch((e: unknown) => {
        if (!abort.signal.aborted)
          setError(
            e instanceof Error ? e.message : "Falha ao consultar receitas.",
          );
      });
    return () => abort.abort();
  }, [filter, key]);
  const analysis = useMemo(() => {
    if (!data) return null;
    const selected = data.partes.filter(
      (part) =>
        (!categories || categories.includes(part.categoria)) &&
        (!groups || groups.includes(part.grupo)),
    );
    const operational = selected.filter((part) => part.operacional),
      outside = selected.filter((part) => !part.operacional);
    const summary = revenueSummary(
      operational,
      data.intervalo.inicio,
      data.intervalo.fim,
      data.hoje,
    );
    const sourceGroups = Object.entries(revenueGroups).map(([group, name]) => ({
      grupo: group as RevenueGroup,
      nome: name,
      valor:
        sumRevenue(
          operational.filter((p) => p.grupo === group),
          "valor",
        ) ?? 0,
    }));
    return { selected, operational, outside, summary, sourceGroups };
  }, [data, groups, categories]);
  if (!filter)
    return (
      <section className="rev-page">
        <p role="alert">
          Os filtros financeiros não estão disponíveis. Atualize a aplicação.
        </p>
      </section>
    );
  function exportRows(rows: RevenuePart[]) {
    if (!data) return;
    exportarCSV("finvista-receitas.csv", [
      [
        "Critério",
        "Início",
        "Fim",
        "Situação",
        "Empresa",
        "Grupo",
        "Operacional",
        "Data",
        "Lançamento",
        "Movimento",
        "Documento",
        "Descrição",
        "Categoria",
        "Centro",
        "Valor selecionado",
        "Principal bruto financeiro",
        "Ajuste atribuído",
        "Líquido financeiro",
        "Observação",
      ],
      ...rows.map((p) => [
        criterionNames[filter!.criterio],
        data.intervalo.inicio,
        data.intervalo.fim,
        filter!.situacoes?.join(" | ") ?? filter!.situacao,
        p.empresa,
        revenueGroups[p.grupo],
        p.operacional ? "Sim" : "Não",
        p.data,
        p.id,
        p.movimento ?? "",
        p.documento ?? "",
        p.descricao,
        p.categoria,
        p.centro,
        p.valor.toFixed(2).replace(".", ","),
        p.principal == null
          ? "Indisponível"
          : p.principal.toFixed(2).replace(".", ","),
        p.ajuste == null
          ? "Indisponível"
          : p.ajuste.toFixed(2).replace(".", ","),
        p.liquido == null
          ? "Indisponível"
          : p.liquido.toFixed(2).replace(".", ","),
        p.ajusteSemVinculo
          ? "Ajuste sem vínculo seguro"
          : "Líquido com ajuste proporcional quando aplicável",
      ]),
    ]);
  }
  const grossAvailable = filter.criterio !== "BAIXA_EXTRATO",
    netAvailable = filter.criterio !== "COMPETENCIA";
  const categoryOptions = [
    ...new Set(
      data?.partes.filter((p) => !p.ajusteSemVinculo).map((p) => p.categoria) ??
        [],
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const monthly =
    analysis?.summary.monthly.map((m) => ({
      ...m,
      label: monthLabel(m.mes),
      bruto: grossAvailable ? m.bruto : null,
      liquido: netAvailable ? m.liquido : null,
    })) ?? [];
  const sourceMonths = new Set(data?.partes.map((p) => p.data.slice(0, 7)) ?? []);
  const datedMonths = [...sourceMonths].sort();
  const chartMonths = monthly.filter((m) => datedMonths.length > 0 && m.mes >= datedMonths[0] && m.mes <= datedMonths[datedMonths.length - 1]).map((m) => sourceMonths.has(m.mes) ? m : { ...m, valor: null, bruto: null, liquido: null, medio: null });
  const visibleMonthly = chartMonths.slice(-60);
  const reviewCategories = [...new Set(analysis?.operational.filter((p) =>
    /\b(emprestimos?|financiamentos?|aplicacao|aplicacoes|resgates?|doacoes)\b/u.test(
      p.categoria.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(),
    ),
  ).map((p) => p.categoria) ?? [])];
  const normalizedSearch = search
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
  const tableRows = (
    tableKind === "operacionais"
      ? (analysis?.operational ?? [])
      : (analysis?.outside ?? [])
  ).filter((p) =>
    `${p.descricao} ${p.documento ?? ""} ${p.categoria} ${p.centro} ${p.empresa}`
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .includes(normalizedSearch),
  );
  const pages = Math.max(1, Math.ceil(tableRows.length / 12)),
    currentPage = Math.min(page, pages - 1);
  const cards = analysis
    ? [
        {
          title: "Receita operacional selecionada",
          value: analysis.summary.valor,
          help: `${criterionNames[filter.criterio]} · mesma elegibilidade dos centros do painel`,
        },
        {
          title: "Bruto financeiro · principal",
          value: grossAvailable ? analysis.summary.bruto : null,
          help: grossAvailable
            ? "Principal dos rateios selecionados; não é faturamento fiscal"
            : "O extrato não decompõe o valor bruto",
        },
        {
          title: "Líquido financeiro",
          value: netAvailable ? analysis.summary.liquido : null,
          help: netAvailable
            ? "Principal + ajustes atribuídos; não deduz despesas e tributos"
            : "Competência não comprova líquido; use Baixa API",
        },
        {
          title: "Média mensal · intervalo",
          value: analysis.summary.mediaMensal,
          help: `Valor registrado dividido pelos ${monthly.length} meses do filtro; não atesta a cobertura dos meses sem registros`,
        },
        {
          title: "Valor médio por lançamento",
          value: analysis.summary.medio,
          help: `${analysis.summary.quantidade} lançamentos distintos com valor positivo · não é ticket por venda`,
        },
        {
          title: "Fora da regra · seleção local",
          value: sumRevenue(analysis.outside, "valor"),
          help: "Valor do critério nos grupos e categorias selecionados. A conciliação mostra também as exclusões anteriores aos filtros.",
        },
      ]
    : [];
  return (
    <section className="rev-page" aria-labelledby="rev-title">
      <header className="rev-header">
        <div>
          <span className="rev-eyebrow">ANÁLISE FINANCEIRA</span>
          <h1 id="rev-title">Receitas</h1>
          <p>
            Serviços, produtos e outras receitas, com a origem de cada valor.
          </p>
        </div>
        <button
          type="button"
          disabled={!data}
          onClick={() => exportRows(analysis?.selected ?? [])}
        >
          Exportar recorte CSV
        </button>
      </header>
      <p className="rev-meta">Análise da base financeira disponível. Bruto e líquido financeiros não equivalem a faturamento fiscal ou lucro.</p>
      {error && (
        <div role="alert" className="rev-error">
          {error}
          <button
            type="button"
            onClick={() => {
              setError("");
              setRevision((v) => v + 1);
            }}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {!data && !error && <p role="status">Carregando receitas…</p>}
      {data && analysis && (
        <>
          <div className="rev-applied" role="status">
            <strong>Dados exibidos: {criterionNames[data.filtro.criterio]}</strong>
            <span>{dateLabel(data.intervalo.inicio)} a {dateLabel(data.intervalo.fim)} · {data.empresas.map((c) => c.nome).join(", ")}</span>
            <span>Os controles de data e situação acima só alteram o relatório após “Aplicar filtro”.</span>
          </div>
          <section
            className="rev-card rev-filters"
            aria-label="Filtros da análise de receitas"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (
                  draftCategories?.length === 0 ||
                  draftGroups?.length === 0
                ) {
                  setNotice(
                    "Selecione ao menos uma categoria e um grupo, ou use Selecionar todas.",
                  );
                  return;
                }
                setGroups(draftGroups);
                setCategories(draftCategories);
                setPage(0);
                setNotice("");
              }}
            >
              <ChecklistFilter
                label="Grupo de receita"
                value={draftGroups}
                onChange={setDraftGroups}
                options={Object.entries(revenueGroups).map(
                  ([value, label]) => ({ value, label }),
                )}
                allLabel="Todos os grupos"
              />
              <ChecklistFilter
                label="Categoria"
                value={draftCategories}
                onChange={setDraftCategories}
                options={categoryOptions.map((value) => ({
                  value,
                  label: value,
                }))}
                allLabel="Todas as categorias"
              />
              <button type="submit" className="rev-primary">
                Aplicar filtros
              </button>
              <button
                type="button"
                onClick={() => {
                  setGroups(undefined);
                  setCategories(undefined);
                  setDraftGroups(undefined);
                  setDraftCategories(undefined);
                  setPage(0);
                  setNotice("");
                }}
              >
                Limpar filtros da análise
              </button>
            </form>
            <p>
              Aplicado: {dateLabel(data.intervalo.inicio)} a{" "}
              {dateLabel(data.intervalo.fim)} ·{" "}
              {criterionNames[filter.criterio]} ·{" "}
              {groups
                ? groups.map((g) => revenueGroups[g as RevenueGroup]).join(", ")
                : "Todos os grupos"}{" "}
              · {categories ? categories.join(", ") : "Todas as categorias"}.
            </p>
          </section>
          {notice && (
            <p role="status" className="rev-notice">
              {notice}
            </p>
          )}
          {analysis.outside.some((p) => p.ajusteSemVinculo) && (
            <p className="rev-notice">
              Há ajustes sem vínculo proporcional seguro, detalhados na tabela
              “Fora da regra operacional”. Eles não entram nos totais
              operacionais.
            </p>
          )}
          <nav className="rev-navigation" aria-label="Seções de receitas">
            {sections.map(([value, label]) => (
              <button key={value} type="button" aria-current={section === value ? "page" : undefined}
                onClick={() => setSection(value)}>{label}</button>
            ))}
          </nav>
          {data.partes.length === 0 ? (
            <section className="rev-card rev-empty" role="status">
              <h2>Sem recebimentos disponíveis neste recorte</h2>
              <p>Não há registros para calcular os indicadores. Isso não confirma receita zero nem importação completa.</p>
              <p>Confira o critério de data, o período e a empresa. “Baixa — extrato importado” depende dos arquivos importados; não usa as baixas da API.</p>
            </section>
          ) : null}
          {section === "overview" && data.partes.length > 0 && <>
          <div className="rev-kpis">
            {cards.map((card) => (
              <article className="rev-card" key={card.title}>
                <h2>{card.title}</h2><strong>{brl(card.value)}</strong><p>{card.help}</p>
              </article>
            ))}
          </div>
          {reviewCategories.length > 0 && <aside className="rev-notice">
            <strong>Revise a composição da receita operacional</strong>
            <p>A regra atual inclui categorias que podem representar entradas não operacionais: {reviewCategories.join(", ")}.</p>
            <p>O nome é apenas um alerta, não uma decisão contábil. Os valores foram preservados. Confira os lançamentos e a regra dos centros com o responsável pelos dados.</p>
            <button type="button" onClick={() => { setSection("records"); setSearch(reviewCategories[0]); setPage(0); }}>Conferir lançamentos</button>
          </aside>}
          {analysis.sourceGroups.find((g) => g.grupo === "NAO_CLASSIFICADA")!
            .valor !== 0 && (
            <p className="rev-notice">
              Há{" "}
              {brl(
                analysis.sourceGroups.find(
                  (g) => g.grupo === "NAO_CLASSIFICADA",
                )!.valor,
              )}{" "}
              em categorias a classificar. Esses valores continuam no total
              operacional, sem serem presumidos como serviços ou produtos.
              <button type="button" onClick={() => setSection("classification")}>Revisar classificação</button>
            </p>
          )}
          <div className="rev-chart-grid">
            <article className="rev-card">
              <h2>{grossAvailable && netAvailable ? "Bruto e líquido por mês" : grossAvailable ? "Principal financeiro por mês" : "Recebimentos do extrato por mês"}</h2>
              <p>
                Base {criterionNames[filter.criterio].toLowerCase()}. Meses sem
                dados não comprovam importação completa. O gráfico limita o eixo entre o primeiro e o último mês com registros na origem; lacunas ficam sem valor, não como receita zero.
              </p>
              <div
                className="rev-chart"
                role="img"
                aria-label="Gráfico de evolução mensal do principal e do líquido financeiro"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={visibleMonthly}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis
                      tickFormatter={(v) =>
                        Number(v).toLocaleString("pt-BR", {
                          notation: "compact",
                        })
                      }
                    />
                    <Tooltip
                      formatter={(value) =>
                        brl(value == null ? null : Number(value))
                      }
                    />
                    <Legend />
                    <ReferenceLine y={0} />
                    {grossAvailable && (
                      <Bar
                        name="Bruto financeiro"
                        dataKey="bruto"
                        fill="#159baf"
                        radius={[3, 3, 0, 0]}
                      />
                    )}
                    {filter.criterio === "BAIXA_EXTRATO" && <Bar name="Valor do extrato" dataKey="valor" fill="#159baf" />}
                    {netAvailable && filter.criterio !== "BAIXA_EXTRATO" && (
                      <Line
                        name="Líquido financeiro"
                        dataKey="liquido"
                        stroke="#d9822b"
                        strokeWidth={2}
                        connectNulls={false}
                        dot={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className="rev-card">
              <h2>Serviços, produtos e outras receitas</h2>
              <p>
                Valor operacional selecionado, agrupado pela classificação da
                categoria.
              </p>
              <div
                className="rev-chart"
                role="img"
                aria-label="Comparação dos quatro grupos de receita"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analysis.sourceGroups}
                    layout="vertical"
                    margin={{ left: 15, right: 15 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      tickFormatter={(v) =>
                        Number(v).toLocaleString("pt-BR", {
                          notation: "compact",
                        })
                      }
                    />
                    <YAxis type="category" dataKey="nome" width={105} />
                    <Tooltip formatter={(v) => brl(Number(v))} />
                    <ReferenceLine x={0} />
                    <Bar name="Receita selecionada" dataKey="valor">
                      {analysis.sourceGroups.map((g) => (
                        <Cell key={g.grupo} fill={colors[g.grupo]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
            <article className="rev-card rev-abc-preceding-chart">
              <h2>Valor médio por lançamento no mês</h2>
              <p>
                Positivos ÷ lançamentos distintos no mês. Rateios não
                multiplicam a contagem.
              </p>
              <div
                className="rev-chart"
                role="img"
                aria-label="Evolução mensal da média por lançamento"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={visibleMonthly}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="label" />
                    <YAxis tickFormatter={(v) => Number(v).toLocaleString("pt-BR", { notation: "compact" })} />
                    <Tooltip
                      formatter={(v) => brl(v == null ? null : Number(v))}
                    />
                    <Line
                      name="Média por lançamento"
                      dataKey="medio"
                      stroke="#8862c8"
                      strokeWidth={2}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>
          {chartMonths.length > 60 && (
            <p className="rev-meta">
              Os gráficos mostram os últimos 60 meses. A tabela mensal e o CSV
              mantêm o recorte completo.
            </p>
          )}
          </>}
          {section === "reconciliation" && data.partes.length > 0 && <RevenueReconciliation key={filter.criterio} data={data} selection={reconciliationSelection} />}
          {section === "monthly" && data.partes.length > 0 && <RevenueMonthlyComparison key={filter.criterio} data={data} selection={reconciliationSelection} />}
          {section === "abc" && data.partes.length > 0 && (
            <RevenueAbc
              key={filter.criterio}
              data={data}
              selection={reconciliationSelection}
            />
          )}
          {section === "overview" && data.partes.length > 0 && <details className="rev-card">
            <summary>Resumo mensal e critérios de cálculo</summary>
            <div className="rev-table-wrap">
              <table>
                <caption>
                  Valores do recorte; meses parciais identificados.
                </caption>
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th>Receita selecionada</th>
                    <th>Bruto financeiro</th>
                    <th>Líquido financeiro</th>
                    <th>Lançamentos positivos</th>
                    <th>Média por lançamento</th>
                  </tr>
                </thead>
                <tbody>
                  {monthly.map((m) => (
                    <tr key={m.mes}>
                      <th>
                        {monthLabel(m.mes)}
                        {m.parcial ? " · parcial" : ""}
                      </th>
                      <td>{brl(m.valor)}</td>
                      <td>{brl(m.bruto)}</td>
                      <td>{brl(m.liquido)}</td>
                      <td>{m.quantidade}</td>
                      <td>{brl(m.medio)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul>
              {data.avisos.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
            <p>
              Não deduzimos a simulação tributária nem despesas do bruto para
              inventar faturamento líquido fiscal. Um traço indica valor não
              disponível ou não comparável.
            </p>
            <h3>Regra operacional por empresa</h3>
            <ul>
              {data.regrasReceita.map((rule) => (
                <li key={rule.clienteId}>
                  {rule.empresa}:{" "}
                  {rule.modo === "AUTOMATICO"
                    ? "centros operacionais identificados pela regra automática; exclui sem centro, centros a revisar, empréstimos, financiamentos, aplicações e resgates"
                    : `centros selecionados: ${rule.centros.join(", ")}`}
                  .
                </li>
              ))}
            </ul>
            <h3>Registros excluídos na origem</h3>
            <p>
              Contagens da base de cada empresa, antes do recorte; não
              representam valores monetários.
            </p>
            <ul>
              {Object.entries(data.exclusoes).map(([reason, count]) => (
                <li key={reason}>
                  {reason}: {count}
                </li>
              ))}
            </ul>
          </details>}
          {section === "records" && data.partes.length > 0 && <section className="rev-card">
            <h2>Lançamentos que compõem os valores</h2>
            <div className="rev-actions">
              <label>
                Exibir
                <select
                  value={tableKind}
                  onChange={(e) => {
                    setTableKind(e.target.value);
                    setPage(0);
                  }}
                >
                  <option value="operacionais">Receitas operacionais</option>
                  <option value="fora">Fora da regra operacional</option>
                </select>
              </label>
              <label>
                Buscar na tabela
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Descrição, documento, categoria ou empresa"
                />
              </label>
              <button type="button" onClick={() => exportRows(tableRows)}>
                CSV desta tabela
              </button>
            </div>
            <p className="rev-meta">
              A busca e o seletor desta tabela não alteram os indicadores e
              gráficos. A contagem por lançamento ignora a repetição dos
              rateios.
            </p>
            <div className="rev-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Empresa / lançamento</th>
                    <th>Categoria / centro</th>
                    <th>Grupo</th>
                    <th>Valor selecionado</th>
                    <th>Ajuste atribuído</th>
                    <th>Líquido financeiro</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows
                    .slice(currentPage * 12, currentPage * 12 + 12)
                    .map((part) => (
                      <tr key={part.chave}>
                        <td>{dateLabel(part.data)}</td>
                        <td>
                          {part.empresa}
                          <strong>{part.descricao}</strong>
                          <small>
                            #{part.id} · {part.documento ?? "Sem documento"}
                          </small>
                        </td>
                        <td>
                          {part.categoria}
                          <small>{part.centro}</small>
                        </td>
                        <td>
                          <span
                            className="rev-group"
                            style={{ borderColor: colors[part.grupo] }}
                          >
                            {revenueGroups[part.grupo]}
                          </span>
                          {part.ajusteSemVinculo && (
                            <small>Ajuste sem vínculo proporcional</small>
                          )}
                        </td>
                        <td>{brl(part.valor)}</td>
                        <td>{brl(part.ajuste)}</td>
                        <td>{brl(part.liquido)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!tableRows.length && <p>Sem registros para esta seleção.</p>}
            <div className="rev-pagination">
              <button
                type="button"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Anterior
              </button>
              <span>
                Página {currentPage + 1} de {pages} · {tableRows.length} rateios
              </span>
              <button
                type="button"
                disabled={currentPage + 1 === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                Próxima
              </button>
            </div>
          </section>}
          {section === "classification" && <section className="rev-card">
            <h2>Classificação das receitas</h2>
            <p>Serviços, produtos e outras receitas dependem de uma classificação por categoria e empresa. Sem associação, o valor permanece “A classificar”, incluído no total operacional. Não atribuímos grupos pelo nome automaticamente.</p>
          {data.podeClassificar && data.empresas.length === 1 && (
            <RevenueClassificationSettings
              key={`${data.empresas[0].id}:${data.empresas[0].classificacao.versao ?? "nova"}`}
              data={data}
              onSaved={() => {
                setNotice("Classificação salva. Atualizando os grupos…");
                setRevision((v) => v + 1);
              }}
              onReload={() => setRevision((v) => v + 1)}
            />
          )}
          {(!data.podeClassificar || data.empresas.length > 1) && (
            <p className="rev-meta">
              A classificação é administrada por empresa.{" "}
              {data.empresas.length > 1
                ? "Selecione uma empresa individual para editar os grupos."
                : "Consulte o administrador para ajustar os grupos."}
            </p>
          )}
          </section>}
        </>
      )}
    </section>
  );
}
