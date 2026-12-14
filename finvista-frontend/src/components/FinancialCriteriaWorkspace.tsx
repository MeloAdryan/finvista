import ChecklistFilter from "./ChecklistFilter";
import FinancialSyncHealth from "./FinancialSyncHealth";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  FinancialViewContext,
  FinancialViewUpdateContext,
} from "../contexts/financialViewContext";
import {
  criterionNames,
  selectionCaption,
  getFinancialView,
  savedViewFilter,
  saveViewFilter,
  viewRange,
  type FinancialView,
  type ViewFilter,
} from "../services/financialViewService";
import "../styles/financial-criteria.css";

const supported = new Set([
  "dashboard",
  "metas",
  "projecao",
  "fluxo-caixa",
  "centros-custo",
  "despesas",
  "receitas",
  "orcamentos",
  "historico",
]);
const periods = {
  SEMANAL: "Semanal",
  MENSAL: "Mensal",
  ANUAL: "Anual",
  TODOS: "Todo período importado",
  PERSONALIZADO: "Personalizado",
};

export default function FinancialCriteriaWorkspace({
  page,
  clienteId,
  consolidado = false,
  usuarioAtendido,
  children,
}: {
  page: string;
  clienteId?: number;
  consolidado?: boolean;
  usuarioAtendido?: number;
  children: ReactNode;
}) {
  const [applied, setApplied] = useState<ViewFilter>(() =>
    savedViewFilter(clienteId),
  );
  const [draft, setDraft] = useState<ViewFilter>(() =>
    savedViewFilter(clienteId),
  );
  const [metadata, setMetadata] = useState<{
    filter: ViewFilter;
    data: FinancialView;
  } | null>(null);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const id = useId();
  const enabled = supported.has(page),
    projection = page === "projecao";
  const scopedFilter = useMemo(
    () => ({
      ...applied,
      categoria: page === "dashboard" ? applied.categoria : "",
      categorias: page === "dashboard" ? applied.categorias : undefined,
      situacoes: page === "dashboard" || page === "receitas" ? applied.situacoes : undefined,
      centros: undefined,
      centro: "",
      clienteId: consolidado ? undefined : clienteId,
      consolidado: consolidado || undefined,
      usuarioAtendido: consolidado ? usuarioAtendido : undefined,
    }),
    [applied, clienteId, consolidado, page, usuarioAtendido],
  );
  const meta = metadata?.filter === scopedFilter ? metadata.data : null;
  const update = useCallback(
    (next: ViewFilter) => {
      const filters = {
        ...next,
        clienteId,
        consolidado: undefined,
        usuarioAtendido: undefined,
      };
      saveViewFilter(filters, clienteId);
      setApplied(filters);
      setDraft(filters);
      setError("");
    },
    [clienteId],
  );
  useEffect(() => {
    if (!enabled || projection || page === "receitas") return;
    const c = new AbortController();
    void getFinancialView(
      {
        ...scopedFilter,
        categoria: "",
        centro: "",
        categorias: undefined,
        centros: undefined,
      },
      c.signal,
    )
      .then((data) => {
        if (!c.signal.aborted) {
          setMetadata({ filter: scopedFilter, data });
          setError("");
        }
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setError(e instanceof Error ? e.message : "Falha nos filtros.");
      });
    return () => c.abort();
  }, [scopedFilter, enabled, projection, page]);
  if (!enabled) return <>{children}</>;
  const baixa =
    draft.criterio === "BAIXA" || draft.criterio === "BAIXA_EXTRATO";
  function submit(e: FormEvent) {
    e.preventDefault();
    const range = viewRange(draft);
    if (range && (!range.inicio || !range.fim || range.inicio > range.fim)) {
      setError("Informe as datas em ordem válida.");
      return;
    }
    if (draft.categorias?.length === 0 || draft.situacoes?.length === 0) {
      setError(
        "Selecione ao menos uma categoria e uma situação, ou use Selecionar todas.",
      );
      return;
    }
    update({ ...draft });
    setFiltersOpen(false);
  }
  const range = projection
    ? viewRange(applied)
    : (meta?.intervalo ?? viewRange(applied));
  return (
    <FinancialViewContext.Provider value={scopedFilter}>
      <FinancialViewUpdateContext.Provider value={update}>
        <FinancialSyncHealth
          clienteId={clienteId}
          consolidado={consolidado}
          usuarioAtendido={usuarioAtendido}
        />
        {page === "dashboard" && (
          <header className="exec-compact-header">
            <div>
              <h1>Painel executivo</h1>
              <p>
                {criterionNames[applied.criterio]} ·{" "}
                {applied.categoria ||
                  selectionCaption(applied.categorias, "Todas as categorias")}
                {applied.situacoes && (
                  <>
                    {" "}
                    ·{" "}
                    {applied.situacoes
                      .map(
                        (s) =>
                          ({
                            PAGAS:
                              applied.criterio === "BAIXA" ||
                              applied.criterio === "BAIXA_EXTRATO"
                                ? "Com baixa conferida"
                                : "Quitadas",
                            ABERTAS: "Em aberto",
                            VENCIDAS: "Vencidas",
                            PARCIAIS: "Parcialmente pagas",
                          })[s],
                      )
                      .join(", ")}
                  </>
                )}
              </p>
            </div>
            <div className="exec-header-actions">
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                aria-label="Selecionar período"
              >
                {range
                  ? applied.periodo === "MENSAL"
                    ? new Date(`${range.inicio}T12:00:00`).toLocaleDateString(
                        "pt-BR",
                        { month: "long", year: "numeric" },
                      )
                    : `${range.inicio.split("-").reverse().join("/")} – ${range.fim.split("-").reverse().join("/")}`
                  : "Todo período"}{" "}
                ▾
              </button>
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls={`${id}-filters`}
                onClick={() => setFiltersOpen((v) => !v)}
              >
                Filtros
              </button>
            </div>
          </header>
        )}
        <section
          id={`${id}-filters`}
          hidden={page === "dashboard" && !filtersOpen}
          className="fvf-page-filters"
          aria-label="Critérios para os gráficos da página"
        >
          <form className="fvf-filters" onSubmit={submit}>
            {!projection && (
              <label htmlFor={`${id}-criterion`}>
                Critério de data
                <select
                  aria-label="Critério de data"
                  id={`${id}-criterion`}
                  value={draft.criterio}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      criterio: e.target.value as ViewFilter["criterio"],
                      situacao: "TODAS",
                      situacoes: undefined,
                    })
                  }
                >
                  {Object.entries(criterionNames).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label htmlFor={`${id}-period`}>
              Período
              <select
                aria-label="Período"
                id={`${id}-period`}
                value={draft.periodo}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    periodo: e.target.value as ViewFilter["periodo"],
                  })
                }
              >
                {Object.entries(periods).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {draft.periodo !== "TODOS" && draft.periodo !== "PERSONALIZADO" && (
              <label>
                Data de referência
                <input
                  type="date"
                  required
                  min="1900-01-01"
                  max="2200-12-31"
                  value={draft.referencia}
                  onChange={(e) =>
                    setDraft({ ...draft, referencia: e.target.value })
                  }
                />
              </label>
            )}
            {draft.periodo === "PERSONALIZADO" && (
              <>
                <label>
                  Data inicial
                  <input
                    type="date"
                    required
                    min="1900-01-01"
                    max="2200-12-31"
                    value={draft.inicio}
                    onChange={(e) =>
                      setDraft({ ...draft, inicio: e.target.value })
                    }
                  />
                </label>
                <label>
                  Data final
                  <input
                    type="date"
                    required
                    min={draft.inicio || "1900-01-01"}
                    max="2200-12-31"
                    value={draft.fim}
                    onChange={(e) =>
                      setDraft({ ...draft, fim: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            {!projection &&
              (page === "dashboard" || page === "receitas" ? (
                <ChecklistFilter
                  label="Situação"
                  allLabel="Todas"
                  value={
                    draft.situacoes ??
                    (draft.situacao === "TODAS" ? undefined : [draft.situacao])
                  }
                  options={
                    baixa
                      ? [{ value: "PAGAS", label: "Com baixa conferida" }]
                      : [
                          { value: "PAGAS", label: "Quitadas" },
                          { value: "ABERTAS", label: "Em aberto" },
                          {
                            value: "VENCIDAS",
                            label: "Vencidas e em aberto hoje",
                          },
                          { value: "PARCIAIS", label: "Parcialmente pagas" },
                        ]
                  }
                  onChange={(v) =>
                    setDraft({
                      ...draft,
                      situacao: "TODAS",
                      situacoes: v as ViewFilter["situacoes"],
                    })
                  }
                />
              ) : (
                <label>
                  Situação
                  <select
                    aria-label="Situação"
                    value={draft.situacao}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        situacao: e.target.value as ViewFilter["situacao"],
                        situacoes: undefined,
                      })
                    }
                  >
                    <option value="TODAS">Todas</option>
                    <option value="PAGAS">
                      {baixa ? "Com baixa conferida" : "Quitadas"}
                    </option>
                    {!baixa && (
                      <>
                        <option value="ABERTAS">Em aberto</option>
                        <option value="VENCIDAS">
                          Vencidas e em aberto hoje
                        </option>
                        <option value="PARCIAIS">Parcialmente pagas</option>
                      </>
                    )}
                  </select>
                </label>
              ))}
            {page === "dashboard" && (
              <ChecklistFilter
                label="Categoria"
                allLabel="Todas as categorias"
                value={draft.categoria ? [draft.categoria] : draft.categorias}
                options={Array.from(
                  new Set(
                    [
                      ...(meta?.categorias ?? []),
                      ...(draft.categorias ?? []),
                      ...(applied.categorias ?? []),
                      draft.categoria,
                      applied.categoria,
                    ].filter(Boolean),
                  ),
                )
                  .sort((a, b) => a.localeCompare(b, "pt-BR"))
                  .map((v) => ({ value: v, label: v }))}
                onChange={(v) =>
                  setDraft({ ...draft, categoria: "", categorias: v })
                }
              />
            )}
            <div className="fvf-buttons">
              <button
                type="button"
                onClick={() => {
                  setDraft(applied);
                  setFiltersOpen(false);
                }}
              >
                Cancelar
              </button>
              <button type="submit">Aplicar filtro</button>
            </div>
          </form>
          {page === "receitas" && JSON.stringify(draft) !== JSON.stringify(applied) && (
            <p role="status">Há alterações de filtro ainda não aplicadas. Os dados abaixo continuam no último critério confirmado. Clique em “Aplicar filtro” para atualizar ou “Cancelar” para descartar.</p>
          )}
          <p className="fvf-filter-caption">
            {projection
              ? "Meses exibidos da projeção"
              : criterionNames[applied.criterio]}
            {range
              ? ` · ${range.inicio.split("-").reverse().join("/")} a ${range.fim.split("-").reverse().join("/")}`
              : " · Todo período importado"}
          </p>
          {error && <p role="alert">{error}</p>}
          {!projection &&
            meta &&
            applied.criterio === "BAIXA_EXTRATO" &&
            meta.linhas.length === 0 && (
              <p role="status">
                Nenhuma movimentação financeira do extrato neste recorte.
                Confira a empresa, o período e a inclusão do extrato. Este
                critério não usa valores por competência nem por vencimento.
              </p>
            )}
          {!projection && meta && (
            <details className="fvf-source-coverage">
              <summary>Critério e cobertura dos dados</summary>
              <p>{meta.aviso}</p>
              {Object.entries(meta.exclusoes)
                .filter(([, n]) => n > 0)
                .map(([label, count]) => (
                  <p key={label}>
                    {label}: {count}
                  </p>
                ))}
            </details>
          )}
        </section>
        {error && page === "dashboard" && !filtersOpen && (
          <p role="alert">{error}</p>
        )}
        {children}
      </FinancialViewUpdateContext.Provider>
    </FinancialViewContext.Provider>
  );
}
