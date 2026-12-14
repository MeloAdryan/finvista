import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  categoryKey,
  revenueGroups,
  saveRevenueClassification,
  type RevenueAnalysis,
  type RevenueGroup,
} from "../services/revenueAnalysisService";
export default function RevenueClassificationSettings({
  data,
  onSaved,
  onReload,
}: {
  data: RevenueAnalysis;
  onSaved: () => void;
  onReload: () => void;
}) {
  const company = data.empresas[0],
    initial = company.classificacao;
  const [draft, setDraft] = useState<Record<string, RevenueGroup>>(() => ({
    ...initial.grupos,
  }));
  const [search, setSearch] = useState(""),
    [selected, setSelected] = useState<string[]>([]),
    [batch, setBatch] = useState<RevenueGroup>("SERVICOS");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const names = new Map<string, string>(
    Object.keys(draft).map((key) => [key, key]),
  );
  data.partes
    .filter((p) => p.operacional)
    .forEach((p) => names.set(categoryKey(p.categoria), p.categoria));
  const rows = [...names.entries()]
    .filter(([, value]) =>
      value
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .includes(search.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()),
    )
    .sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const abort = new AbortController();
    pending.current = abort;
    setBusy(true);
    setError("");
    try {
      await saveRevenueClassification(
        { ...initial, grupos: draft },
        abort.signal,
      );
      if (!abort.signal.aborted) onSaved();
    } catch (e) {
      if (!abort.signal.aborted)
        setError(
          e instanceof Error ? e.message : "Falha ao salvar classificação.",
        );
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  return (
    <details className="rev-card rev-settings">
      <summary>Classificar categorias · {company.nome}</summary>
      <p>
        Associe categorias a serviços, produtos ou outras receitas. Sem
        associação, ficam em “A classificar”. Esta configuração analítica não
        altera lançamentos nem a regra dos centros de receita.
      </p>
      <form onSubmit={(event) => void save(event)}>
        <fieldset disabled={busy}>
          <label>
            Buscar categoria
            <input value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div className="rev-actions">
            <button
              type="button"
              onClick={() => setSelected(rows.map(([key]) => key))}
            >
              Selecionar visíveis
            </button>
            <button type="button" onClick={() => setSelected([])}>
              Limpar seleção
            </button>
            <label>
              Grupo em lote
              <select
                value={batch}
                onChange={(e) => setBatch(e.target.value as RevenueGroup)}
              >
                {Object.entries(revenueGroups).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!selected.length}
              onClick={() =>
                setDraft((old) => ({
                  ...old,
                  ...Object.fromEntries(selected.map((key) => [key, batch])),
                }))
              }
            >
              Aplicar a {selected.length} selecionadas
            </button>
          </div>
          <div className="rev-classification-list">
            {rows.map(([key, label]) => (
              <div key={key}>
                <label className="rev-checkbox">
                  <input
                    type="checkbox"
                    checked={selected.includes(key)}
                    onChange={(e) =>
                      setSelected((old) =>
                        e.target.checked
                          ? [...old, key]
                          : old.filter((k) => k !== key),
                      )
                    }
                  />
                  {label}
                </label>
                <select
                  aria-label={`Grupo da categoria ${label}`}
                  value={draft[key] ?? "NAO_CLASSIFICADA"}
                  onChange={(e) =>
                    setDraft((old) => ({
                      ...old,
                      [key]: e.target.value as RevenueGroup,
                    }))
                  }
                >
                  {Object.entries(revenueGroups).map(([value, name]) => (
                    <option key={value} value={value}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          {!rows.length && (
            <p>Nenhuma categoria operacional disponível neste recorte.</p>
          )}
          {error && (
            <p role="alert" className="rev-error">
              {error}
            </p>
          )}
          <div className="rev-actions">
            <button type="submit" className="rev-primary">
              {busy ? "Salvando…" : "Salvar classificação"}
            </button>
            <button type="button" onClick={onReload}>
              Recarregar classificação
            </button>
          </div>
        </fieldset>
      </form>
    </details>
  );
}
