import { useEffect, useState } from "react";
import { revenueSettings, saveRevenueSettings, type RevenueSettings } from "../services/revenueCenterService";
import "../styles/revenue-center-settings.css";
const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
export default function RevenueCenterSettings({ clienteId }: { clienteId?: number }) {
  const [data, setData] = useState<RevenueSettings | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [automatic, setAutomatic] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const c = new AbortController();
    revenueSettings(c.signal).then(d => {
      if (c.signal.aborted) return;
      if (clienteId != null && d.regra.clienteId !== clienteId) throw new Error("A empresa selecionada mudou. Atualize a página.");
      setData(d); setAutomatic(d.regra.modo === "AUTOMATICO");
      setSelected(d.regra.modo === "AUTOMATICO" ? d.disponiveis : d.regra.centros);
    }).catch(e => { if (!c.signal.aborted) setError(e instanceof Error ? e.message : "Falha ao consultar regras."); });
    return () => c.abort();
  }, [clienteId, open]);
  async function save() {
    if (!data) return;
    setSaving(true); setError("");
    try { await saveRevenueSettings(data, selected, automatic); window.location.reload(); }
    catch (e) { setError(e instanceof Error ? e.message : "Falha ao salvar."); setSaving(false); }
  }
  return <details className="rc-settings" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Regras de receita (opcional)</summary>
    {error && <p role="alert">{error}</p>}
    {!data && !error && open && <p role="status">Consultando regras…</p>}
    {data && <>
      <p>Modo atual de {data.regra.empresa}: <strong>{data.regra.modo === "AUTOMATICO" ? "automático" : "personalizado"}</strong>.</p>
      <p>No modo automático, receitas com centro válido são incluídas sem cadastrar ou selecionar centros.
        Sem centro, centros a revisar e centros identificados como empréstimos, financiamentos, aplicações ou resgates ficam fora.
        O tipo, os rateios, as baixas e os filtros de data da origem continuam sendo respeitados.</p>
      {data.podeEditar ? <>
        <label><input type="radio" name="revenue-mode" checked={automatic} disabled={saving} onChange={() => setAutomatic(true)} /> Automático (padrão)</label>
        <label><input type="radio" name="revenue-mode" checked={!automatic} disabled={saving} onChange={() => setAutomatic(false)} /> Personalizar uma exceção</label>
        {!automatic && <>
          <label>Buscar centro<input type="search" value={search} disabled={saving} onChange={e => setSearch(e.target.value)} /></label>
          <button type="button" disabled={saving} onClick={() => setSelected(data.disponiveis)}>Marcar todos os disponíveis</button>{" "}
          <button type="button" disabled={saving} onClick={() => setSelected([])}>Limpar seleção</button>
          <fieldset disabled={saving}><legend>Centros incluídos na exceção</legend>
            <div className="rc-options">{data.disponiveis.filter(c => c.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(c =>
              <label key={c}><input type="checkbox" checked={selected.some(value => key(value) === key(c))} onChange={e =>
                setSelected(e.target.checked ? [...selected, c] : selected.filter(x => key(x) !== key(c)))} />{c}</label>)}</div>
          </fieldset>
          <p>{selected.length} centro(s) selecionado(s). A exceção também afeta os períodos históricos do indicador.</p>
        </>}
        <button type="button" disabled={saving || (!automatic && selected.length === 0)} onClick={() => void save()}>
          {saving ? "Salvando…" : "Salvar regra e atualizar painel"}</button>
      </> : <p>As regras são aplicadas automaticamente. Somente administradores podem salvar exceções.</p>}
    </>}
  </details>;
}
