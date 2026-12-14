import { useMemo, useState } from "react";
import { exportarCSV } from "../services/dashboardAnalysisService";
import { criterionNames } from "../services/financialViewService";
import {
  revenueGroups,
  type RevenueAnalysis,
} from "../services/revenueAnalysisService";
import {
  defaultReconciliationBasis,
  outsideReasonNames,
  reconcileRevenue,
  type ReconciliationBasis,
  type ReconciliationSelection,
} from "../services/revenueReconciliation";
import "../styles/revenue-reconciliation.css";

const money = (value: number | null) =>
  value == null
    ? "—"
    : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const percentage = (value: number | null) =>
  value == null
    ? "—"
    : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const csvMoney = (value: number | null) =>
  value == null ? "Indisponível" : value.toFixed(2).replace(".", ",");

export default function RevenueReconciliation({
  data,
  selection,
}: {
  data: RevenueAnalysis;
  selection: ReconciliationSelection;
}) {
  const criterion = data.filtro.criterio;
  const [basis, setBasis] = useState<ReconciliationBasis>(() =>
    defaultReconciliationBasis(criterion),
  );
  const [page, setPage] = useState(0);
  const computed = useMemo(() => {
    try {
      return {
        result: reconcileRevenue(data.partes, criterion, selection, basis),
        error: "",
      };
    } catch (error) {
      return {
        result: null,
        error:
          error instanceof Error
            ? error.message
            : "Não foi possível conciliar os dados.",
      };
    }
  }, [data, criterion, selection, basis]);
  const { result, error } = computed;
  const cash = criterion === "BAIXA" || criterion === "BAIXA_EXTRATO";
  const basisName =
    basis === "LIQUIDO"
      ? "Líquido financeiro"
      : criterion === "BAIXA_EXTRATO"
        ? "Valor do extrato (sem decomposição do principal)"
        : "Principal / valor do critério";
  const totalName = cash
    ? "Recebimentos disponíveis no recorte"
    : "Valores de receita disponíveis no recorte";
  const pages = Math.max(1, Math.ceil((result?.details.length ?? 0) / 10));
  const currentPage = Math.min(page, pages - 1);
  function exportReconciliation() {
    if (!result) return;
    const context = [
      criterionNames[criterion],
      data.intervalo.inicio,
      data.intervalo.fim,
      data.filtro.situacoes?.join(" | ") ?? data.filtro.situacao,
      basisName,
      selection.groups
        ?.map((g) => revenueGroups[g as keyof typeof revenueGroups])
        .join(" | ") ?? "Todos os grupos",
      selection.categories?.join(" | ") ?? "Todas as categorias",
      result.status,
    ];
    const rows: (string | number)[][] = [];
    const row = (
      section: string,
      label: string,
      value: number | null,
      percent: number | null = null,
      company = "",
      center = "",
      category = "",
    ) => {
      rows.push([
        ...context,
        section,
        label,
        company,
        center,
        category,
        csvMoney(value),
        percent == null ? "Indisponível" : percent.toFixed(4).replace(".", ","),
      ]);
    };
    row(
      "Conciliação",
      totalName,
      result.total,
      result.total != null && result.total > 0 ? 100 : null,
    );
    row(
      "Conciliação",
      "Fora da regra operacional",
      result.outside,
      result.percentages.outside,
    );
    row(
      "Conciliação",
      "Receitas operacionais disponíveis",
      result.operational,
      result.percentages.operational,
    );
    row(
      "Conciliação",
      "Operacionais fora dos filtros locais",
      result.filteredOut,
      result.percentages.filteredOut,
    );
    row(
      "Conciliação",
      "Receita operacional selecionada",
      result.selected,
      result.percentages.selected,
    );
    row("Conciliação", "Diferença aritmética", result.residual);
    result.reasons.forEach((r) =>
      row("Motivo fora da regra", r.label, r.value, r.percent),
    );
    result.groups.forEach((g) => {
      row(
        "Grupo disponível",
        revenueGroups[g.group],
        g.available.value,
        g.available.percent,
      );
      row(
        "Grupo selecionado",
        revenueGroups[g.group],
        g.selected.value,
        g.selected.percent,
      );
    });
    result.details.forEach((d) =>
      row(
        "Detalhamento fora da regra",
        outsideReasonNames[d.reason],
        d.value,
        d.percent,
        d.company,
        d.center,
        d.category,
      ),
    );
    exportarCSV("finvista-conciliacao-recebimentos.csv", [
      [
        "Critério",
        "Início",
        "Fim",
        "Situação",
        "Base",
        "Filtro de grupos",
        "Filtro de categorias",
        "Estado aritmético",
        "Seção",
        "Item",
        "Empresa",
        "Centro",
        "Categoria",
        "Valor",
        "% do total",
      ],
      ...rows,
    ]);
  }
  return (
    <section
      className="rev-card rev-reconciliation"
      aria-labelledby="rev-reconciliation-title"
    >
      <header className="rev-reconciliation-header">
        <div>
          <h2 id="rev-reconciliation-title">
            {cash
              ? "Conciliação dos recebimentos"
              : "Conciliação das receitas por critério"}
          </h2>
          <p>
            Do total disponível à receita operacional selecionada, sem ocultar
            os valores excluídos.
          </p>
        </div>
        <div className="rev-actions">
          <label>
            Base da conciliação
            <select
              value={basis}
              onChange={(event) =>
                setBasis(event.target.value as ReconciliationBasis)
              }
            >
              {criterion !== "COMPETENCIA" && (
                <option value="LIQUIDO">Líquido financeiro</option>
              )}
              <option value="CRITERIO">
                {criterion === "BAIXA_EXTRATO"
                  ? "Valor do extrato"
                  : "Principal / valor do critério"}
              </option>
            </select>
          </label>
          <button
            type="button"
            disabled={!result}
            onClick={exportReconciliation}
          >
            CSV da conciliação
          </button>
        </div>
      </header>
      <p className="rev-meta">
        Base: {basisName} · {criterionNames[criterion]} ·{" "}
        {data.intervalo.inicio.split("-").reverse().join("/")} a{" "}
        {data.intervalo.fim.split("-").reverse().join("/")}.
      </p>
      {!cash && (
        <p className="rev-notice">
          Este critério não representa necessariamente dinheiro recebido. Para
          conciliar recebimentos realizados, selecione Baixa — API ou Baixa —
          extrato.
        </p>
      )}
      {basis === "LIQUIDO" && (
        <p className="rev-meta">
          Inclui os ajustes financeiros atribuídos aos rateios. Pode diferir dos
          cartões baseados no principal; não representa faturamento fiscal
          líquido.
        </p>
      )}
      {error && (
        <p role="alert" className="rev-error">
          {error}
        </p>
      )}
      {result && (
        <>
          <ol
            className="rev-reconciliation-bridge"
            aria-label="Etapas da conciliação"
          >
            {[
              {
                sign: "1",
                label: totalName,
                value: result.total,
                percent: result.total != null && result.total > 0 ? 100 : null,
              },
              {
                sign: "−",
                label: "Fora da regra operacional",
                value: result.outside,
                percent: result.percentages.outside,
              },
              {
                sign: "=",
                label: "Receitas operacionais disponíveis",
                value: result.operational,
                percent: result.percentages.operational,
              },
              ...(result.localFilters
                ? [
                    {
                      sign: "−",
                      label: "Operacionais fora dos filtros locais",
                      value: result.filteredOut,
                      percent: result.percentages.filteredOut,
                    },
                  ]
                : []),
              {
                sign: "=",
                label: "Receita operacional selecionada",
                value: result.selected,
                percent: result.percentages.selected,
              },
            ].map((step, index) => (
              <li
                key={step.label}
                className={
                  index === 0 ||
                  step.label === "Receita operacional selecionada"
                    ? "rev-reconciliation-total"
                    : undefined
                }
              >
                <span className="rev-reconciliation-sign" aria-hidden="true">
                  {step.sign}
                </span>
                <span>{step.label}</span>
                <strong>{money(step.value)}</strong>
                <small>{percentage(step.percent)}</small>
              </li>
            ))}
          </ol>
          <p className="rev-meta">
            {result.allocations} rateios de {result.entries} lançamentos
            distintos. O total e os motivos fora da regra usam todas as
            categorias e grupos do recorte de data/situação. Os filtros locais
            reduzem somente a receita operacional selecionada.
          </p>
          <p
            role="status"
            className={
              result.status === "FECHA"
                ? "rev-reconciliation-status"
                : "rev-notice"
            }
          >
            {result.status === "FECHA"
              ? `Os valores fecham entre si. Diferença aritmética: ${money(result.residual)}.`
              : result.status === "INCOMPLETA"
                ? `Conciliação incompleta nesta base: ${result.unavailable} rateio(s) sem valor disponível. Um traço não significa zero.`
                : `Há diferença aritmética de ${money(result.residual)}. Revise os dados antes de usar o total.`}{" "}
            Esta verificação não confirma que toda a base do Conta Azul foi
            importada.
          </p>
          <p className="rev-meta rev-reconciliation-scroll-hint">
            Deslize as tabelas para ver todas as colunas.
          </p>
          <div className="rev-reconciliation-tables">
            <div>
              <h3>O que ficou fora da regra operacional</h3>
              <div className="rev-table-wrap">
                <table>
                  <caption>
                    Motivos dos rateios excluídos pelo servidor; não altera a
                    regra da empresa.
                  </caption>
                  <thead>
                    <tr>
                      <th>Motivo</th>
                      <th>Valor</th>
                      <th>% do total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.reasons.map((reason) => (
                      <tr key={reason.reason}>
                        <th scope="row">{reason.label}</th>
                        <td>{money(reason.value)}</td>
                        <td>{percentage(reason.percent)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!result.reasons.length && (
                <p>Nenhum rateio fora da regra neste recorte.</p>
              )}
            </div>
            <div>
              <h3>Divisão das receitas operacionais</h3>
              <div className="rev-table-wrap">
                <table>
                  <caption>
                    Disponível antes dos filtros locais e selecionado depois
                    deles.
                  </caption>
                  <thead>
                    <tr>
                      <th>Grupo</th>
                      <th>Disponível</th>
                      <th>Selecionado</th>
                      <th>% do total selecionado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.groups.map((group) => (
                      <tr key={group.group}>
                        <th scope="row">{revenueGroups[group.group]}</th>
                        <td>{money(group.available.value)}</td>
                        <td>{money(group.selected.value)}</td>
                        <td>
                          {percentage(
                            result.selected != null &&
                              result.selected > 0 &&
                              group.selected.value != null
                              ? (group.selected.value / result.selected) * 100
                              : null,
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="rev-meta">
                “A classificar” permanece no total operacional. Classificar uma
                categoria não muda sua elegibilidade nem seu valor.
              </p>
            </div>
          </div>
          <details>
            <summary>Detalhar os valores fora da regra</summary>
            <div className="rev-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Motivo / centro</th>
                    <th>Categoria</th>
                    <th>Valor</th>
                    <th>% do total</th>
                  </tr>
                </thead>
                <tbody>
                  {result.details
                    .slice(currentPage * 10, currentPage * 10 + 10)
                    .map((d) => (
                      <tr
                        key={JSON.stringify([
                          d.reason,
                          d.companyId,
                          d.center,
                          d.category,
                        ])}
                      >
                        <td>{d.company}</td>
                        <td>
                          {outsideReasonNames[d.reason]}
                          <small>{d.center || "Sem centro de custo"}</small>
                        </td>
                        <td>{d.category}</td>
                        <td>{money(d.value)}</td>
                        <td>{percentage(d.percent)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!result.details.length && <p>Sem valores fora da regra.</p>}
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
            <p className="rev-meta">
              O CSV da conciliação inclui todo o detalhamento, independentemente
              da página visível.
            </p>
          </details>
          <details>
            <summary>Como esta conciliação é calculada</summary>
            <ul>
              <li>
                Total disponível − fora da regra operacional − operacionais fora
                dos filtros locais = receita operacional selecionada. Os valores
                são somados em centavos.
              </li>
              <li>
                Somente os rateios de receita devolvidos pela consulta atual
                entram nesta conta. Transferências, saldos iniciais e registros
                descartados na origem não são presumidos como recebimentos
                disponíveis.
              </li>
              <li>
                A elegibilidade vem do backend. Os motivos agrupam somente
                rateios já excluídos, pelo centro informado; descrições de
                lançamentos não são usadas para decidir exclusões.
              </li>
              <li>
                Estornos e devoluções não são retirados automaticamente. Seguem
                a regra operacional da origem; valores negativos mantêm seu
                sinal, podendo reduzir o total ou produzir participações
                negativas.
              </li>
              <li>
                Os percentuais de exclusões usam o total disponível como
                denominador; a última coluna dos grupos usa a receita
                selecionada. Com denominador nulo, zero ou negativo, o
                percentual fica indisponível.
              </li>
              <li>
                Principal não inclui os ajustes financeiros. No extrato não há
                decomposição do principal. Competência não informa líquido
                financeiro.
              </li>
              <li>
                A soma consolidada respeita o escopo de empresas autorizado e
                não elimina operações entre empresas. Rateios não são contados
                como vendas.
              </li>
            </ul>
          </details>
        </>
      )}
    </section>
  );
}
