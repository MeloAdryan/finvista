import { useEffect, useRef, useState, type FormEvent } from "react";
import { annexes, calculateTax, taxStatus, type Annex, type TaxRegime, type TaxRequest, type TaxResult } from "../services/taxSimulationService";
import "../styles/tax-simulation.css";

const states = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const labels: Record<Annex, string> = { anexoI: "Anexo I", anexoII: "Anexo II", anexoIII: "Anexo III", anexoIV: "Anexo IV", anexoV: "Anexo V" };
const decimal = (value: FormDataEntryValue | null) => String(value ?? "").trim().replace(",", ".");
const money = (value: number | null) => value === null ? "—" : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const moneyPattern = "[0-9]{1,13}([.,][0-9]{1,2})?";
const ratePattern = "[0-9]{1,3}([.,][0-9]{1,34})?";

export default function TaxSimulation({ empresaNome }: { empresaNome?: string }) {
  const [regime, setRegime] = useState<TaxRegime>("REGULAR");
  const [documento, setDocumento] = useState("55");
  const [data, setData] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }));
  const [ready, setReady] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TaxResult | null>(null);
  const pending = useRef<AbortController | null>(null);
  const sending = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    void taxStatus(abort.signal).then(status => setReady(status.habilitada)).catch((e: unknown) => {
      if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Não foi possível conferir a configuração local.");
    });
    return () => { abort.abort(); pending.current?.abort(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !ready) return;
    setResult(null); setError("");
    const fields = new FormData(event.currentTarget);
    const body: TaxRequest = {
      regime, documento: Number(documento), data,
      baseCalculo: decimal(fields.get("base")), classificacao: String(fields.get("classificacao")),
      escopoConfirmado: fields.get("escopo") === "on",
      ...(documento === "91" ? { nbs: String(fields.get("nomenclatura") || "") || undefined }
        : { ncm: String(fields.get("nomenclatura") || "") || undefined }),
    };
    if (regime === "REGULAR") {
      body.uf = String(fields.get("uf")); body.municipio = Number(fields.get("municipio")); body.cst = String(fields.get("cst"));
      if (Number(data.slice(0, 4)) >= 2027) body.aliquotas = { cbs: decimal(fields.get("cbs")), ibsEstadual: decimal(fields.get("ibsEstadual")), ibsMunicipal: decimal(fields.get("ibsMunicipal")) };
    } else {
      body.atividade = String(fields.get("atividade"));
      const fator = fields.get("fatorR"); if (fator) body.fatorR = fator === "true";
      body.simples = {};
      for (const annex of annexes) {
        const cbs = decimal(fields.get(`${annex}-cbs`)), ibs = decimal(fields.get(`${annex}-ibs`));
        if (cbs || ibs) {
          if (!cbs || !ibs) { setError(`Preencha CBS e IBS juntos no ${labels[annex]}. Zero deve ser informado explicitamente.`); return; }
          body.simples[annex] = { pCBSSN: cbs, pIBSSN: ibs };
        }
      }
      if (!Object.keys(body.simples).length) { setError("Preencha as alíquotas efetivas do anexo utilizado pela atividade."); return; }
    }
    const abort = new AbortController(); pending.current = abort; sending.current = true; setBusy(true);
    try { const value = await calculateTax(body, abort.signal); if (!abort.signal.aborted) setResult(value); }
    catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Falha no cálculo."); }
    finally { sending.current = false; if (!abort.signal.aborted) setBusy(false); }
  }
  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: "application/json;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `simulacao-tributaria-${result.id}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="tax-page" aria-labelledby="tax-title">
    <header><span className="tax-eyebrow">PLANEJAMENTO · SIMULAÇÃO LOCAL</span><h1 id="tax-title">Simulação tributária</h1>
      <p>{empresaNome ? `${empresaNome} · ` : ""}Estime CBS e IBS de uma operação, com as calculadoras da Receita Federal.</p></header>
    <aside className="tax-note">Esta estimativa fica separada dos seus dados financeiros. Não gera lançamentos, não altera o resultado do painel e não representa o DAS completo.</aside>
    {ready === null && !error && <p role="status">Conferindo configuração local…</p>}
    {ready === false && <p role="status" className="tax-note">O simulador está desativado no backend. Siga o guia do pacote para iniciar as calculadoras e habilitar a integração local.</p>}
    <form className="tax-card" onSubmit={event => void submit(event)} onChange={() => { setResult(null); setError(""); }}>
      <fieldset disabled={busy || !ready}>
        <legend>Dados da operação</legend><div className="tax-grid">
          <label>Regime de IBS/CBS<select value={regime} onChange={e => setRegime(e.target.value as TaxRegime)}><option value="REGULAR">Regime regular</option><option value="SIMPLES">Simples Nacional</option></select></label>
          <label>Documento<select value={documento} onChange={e => setDocumento(e.target.value)}><option value="55">NF-e · mercadoria</option><option value="65">NFC-e · mercadoria</option><option value="91">NFS-e · serviço</option></select></label>
          <label>Data do fato gerador<input name="data" type="date" required min={regime === "SIMPLES" ? "2027-01-01" : "2026-01-01"} max="2100-12-31" value={data} onChange={e => setData(e.target.value)} /></label>
          <label>Base de cálculo (R$)<input name="base" inputMode="decimal" required pattern={moneyPattern} placeholder="1000,00" /><small>Informe a base fiscal já apurada, sem separador de milhar.</small></label>
          <label>Classificação tributária · cClassTrib<input name="classificacao" inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} placeholder="6 dígitos" /></label>
          <label>{documento === "91" ? "NBS do serviço" : "NCM da mercadoria"}<input key={`${regime}-${documento}`} name="nomenclatura" inputMode="numeric" required={regime === "REGULAR"} pattern={documento === "91" ? "[0-9]{9}" : "[0-9]{8}"} maxLength={documento === "91" ? 9 : 8} /><small>{regime === "SIMPLES" ? "Informe quando exigido pela classificação; a calculadora confere a necessidade." : "Informe o código fiscal da operação."}</small></label>
          {regime === "REGULAR" && <><label>UF<select name="uf" required defaultValue=""><option value="" disabled>Selecione</option>{states.map(uf => <option key={uf}>{uf}</option>)}</select></label>
            <label>Município · código IBGE<input name="municipio" inputMode="numeric" pattern="[0-9]{7}" required maxLength={7} /></label>
            <label>CST de IBS/CBS<input name="cst" inputMode="numeric" required pattern="[0-9]{3}" maxLength={3} /></label></>}
          {regime === "SIMPLES" && <><label>Atividade do Simples · cAtivSN<input name="atividade" required inputMode="numeric" pattern="[0-9]{2}" maxLength={2} /><small>Código oficial de atividade, não é o CNAE.</small></label>
            <label>Fator R<select name="fatorR" defaultValue=""><option value="">Não se aplica</option><option value="true">Igual ou superior a 28%</option><option value="false">Inferior a 28%</option></select><small>Obrigatório quando a atividade 09 for utilizada.</small></label></>}
        </div>
      </fieldset>
      <fieldset disabled={busy || !ready}><legend>{regime === "REGULAR" ? "Alíquotas do cenário" : "Alíquotas efetivas do período"}</legend>
        {regime === "REGULAR" ? Number(data.slice(0, 4)) < 2027 ? <p>Para 2026, a calculadora utiliza as alíquotas disponíveis na sua base.</p> : <><p>Informe as alíquotas nominais aprovadas para o cenário. Não preenchemos percentuais automaticamente.</p><div className="tax-grid">
          {[["cbs", "CBS (%)"], ["ibsEstadual", "IBS estadual (%)"], ["ibsMunicipal", "IBS municipal (%)"]].map(([name, label]) => <label key={name}>{label}<input name={name} inputMode="decimal" required pattern="[0-9]{1,3}([.,][0-9]{1,4})?" /></label>)}
        </div></> : <><p>Copie os percentuais efetivos da tabela do contribuinte para o período. Preencha apenas os anexos utilizados; a calculadora resolve o anexo pela atividade e pelo fator R. Não é uma alíquota única do DAS.</p>
          <div className="tax-annexes">{annexes.map(annex => <div key={annex}><strong>{labels[annex]}</strong><label>CBS (%)<input name={`${annex}-cbs`} inputMode="decimal" pattern={ratePattern} /></label><label>IBS (%)<input name={`${annex}-ibs`} inputMode="decimal" pattern={ratePattern} /></label></div>)}</div></>}
      </fieldset>
      <fieldset disabled={busy || !ready}><legend>Escopo desta primeira etapa</legend>
        <p>Uma operação sem Imposto Seletivo, retenções, créditos ou compra governamental. No Simples: ME/EPP com CBS e IBS pelo Simples, sem impedimento por sublimite. Para NFS-e: tributos federais e ISS pelo Simples, serviço tributável, sem retenção ou benefício municipal do ISS.</p>
        <label className="tax-check"><input type="checkbox" name="escopo" required />Confirmo que a operação corresponde a esse enquadramento e que os códigos, a base e as alíquotas foram conferidos.</label>
      </fieldset>
      {error && <p role="alert" className="tax-error">{error}</p>}
      <button className="tax-primary" type="submit" disabled={busy || !ready}>{busy ? "Calculando…" : "Calcular estimativa"}</button>
    </form>
    {result && <section className="tax-card" aria-labelledby="tax-result" aria-live="polite">
      <h2 id="tax-result">{result.estado === "ESTIMATIVA" ? "Resultado estimado" : "Operação não calculada"}</h2>
      {result.estado === "ESTIMATIVA" && <div className="tax-totals">{[["CBS estimada", result.cbs], ["IBS estimado", result.ibs], ["Total de CBS e IBS", result.total]].map(([label, value]) => <div key={String(label)}><span>{label}</span><strong>{money(value as number | null)}</strong></div>)}</div>}
      <ul>{result.avisos.map(text => <li key={text}>{text}</li>)}</ul>
      <p className="tax-meta">Calculado em {new Date(result.calculadoEm).toLocaleString("pt-BR")} · Calculadora: {result.versaoApp} · Base: {result.versaoBase}</p>
      <details><summary>Detalhes e memória da calculadora</summary><pre>{JSON.stringify(result.detalhes, null, 2)}</pre></details>
      <button type="button" onClick={download}>Baixar registro da simulação</button>
    </section>}
  </section>;
}
