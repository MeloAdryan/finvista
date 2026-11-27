import { useEffect, useState } from "react";
import { revenueSettings, saveRevenueSettings, type RevenueSettings } from "../services/revenueCenterService";
import "../styles/revenue-center-settings.css";
const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
export default function RevenueCenterSettings({ clienteId }: { clienteId?: number }) {
  const [data, setData] = useState<RevenueSettings | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    revenueSettings(c.signal).then(d => {
      if (c.signal.aborted) return;
      if (clienteId != null && d.regra.clienteId !== clienteId) throw new Error("A empresa selecionada mudou. Atualize a página.");
      setData(d); setSelected(d.regra.centros);
    }).catch(e => { if (!c.signal.aborted) setError(e instanceof Error ? e.message : "Falha ao carregar configuração."); });
    return () => c.abort();
  }, [clienteId]);
  async function save() {
    if (!data) return;
    setSaving(true); setError("");
    try { await saveRevenueSettings(data, selected); window.location.reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Falha ao salvar."); setSaving(false); }
  }
  return <section className="rc-settings" aria-label="Centros de receita da empresa">
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Consultando configuração de receitas…</p>}
    {data && <>
      <p><strong>Receitas de {data.regra.empresa}:</strong>{" "}
        {data.regra.configurada ? data.regra.centros.join(", ") : "centros operacionais ainda não configurados."}</p>
      <p>O indicador inclui somente os rateios dos centros selecionados. Sem centro, centros a revisar,
        empréstimos e aplicações ficam fora. O critério de data e o fluxo de caixa são preservados.</p>
      {data.podeEditar ? <details>
        <summary>Configurar centros de receita</summary>
        <label>Buscar centro<input type="search" value={search} disabled={saving} onChange={e => setSearch(e.target.value)} /></label>
        <fieldset disabled={saving}><legend>Marque os centros que representam receita operacional desta empresa</legend>
          <div className="rc-options">{data.disponiveis.filter(c => c.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(c =>
            <label key={c}><input type="checkbox" checked={selected.some(value => key(value) === key(c))} onChange={e =>
              setSelected(e.target.checked ? [...selected, c] : selected.filter(x => key(x) !== key(c)))} />{c}</label>)}</div>
        </fieldset>
        {data.disponiveis.length === 0 && <p>Não há centros operacionais disponíveis nas receitas importadas desta empresa. Revise a classificação na origem.</p>}
        <p>{selected.length} centro(s) selecionado(s). A alteração também recalcula os períodos históricos do indicador.</p>
        <button type="button" disabled={saving || selected.length === 0} onClick={() => void save()}>
          {saving ? "Salvando…" : "Salvar configuração e atualizar painel"}</button>
      </details> : <p>Solicite ao administrador a revisão dos centros de receita.</p>}
    </>}
  </section>;
}
