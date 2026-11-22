import { useEffect, useState } from "react";
import { apiFetch } from "../config/http";
import { API_URL } from "../config/api";
import "../styles/financial-sync-health.css";

type Saude = {
  clienteId: number;
  idadeSegundos: number | null;
  pendencias: number;
  conferencia: string;
  conferidoEm: string | null;
  conferenciaMensal: string | null;
  conectada: boolean;
  identidadeConfirmada: boolean;
  empresaExternaId: string | null;
};
type Linha = {
  mes: string; tipo: string;
  quantidadeApi: number; quantidadeBanco: number;
  totalApi: number; totalBanco: number;
  pagoApi: number; pagoBanco: number;
  abertoApi: number; abertoBanco: number;
};
type Snapshot = { key: string; rows: Saude[]; em: number; erro: boolean };
type Props = {
  clienteId?: number;
  consolidado?: boolean;
  usuarioAtendido?: number;
  detalhes?: boolean;
  nomeEmpresa?: string;
};
const dinheiro = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const rotulos: Record<string, string> = {
  CONFERIDO: "Conferido no encerramento",
  DIVERGENTE: "Diferenças na conferência",
  NAO_VERIFICAVEL: "Conferência não verificável",
  ESCOPO_INCREMENTAL: "Última coleta incremental",
  INCOMPLETA: "Conferência incompleta",
  SEM_CONFERENCIA: "Sem conferência registrada",
};
function idade(s: number | null) {
  if (s === null) return "Primeira atualização ainda não concluída";
  if (s < 60) return "Atualizado há menos de um minuto";
  if (s < 3600) return `Atualizado há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `Atualizado há ${Math.floor(s / 3600)} h`;
  return `Atualizado há ${Math.floor(s / 86400)} dia(s)`;
}

export default function FinancialSyncHealth({
  clienteId, consolidado = false, usuarioAtendido, detalhes = false, nomeEmpresa,
}: Props) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const key = `${clienteId ?? ""}:${consolidado}:${usuarioAtendido ?? ""}`;
  useEffect(() => {
    if (!consolidado && clienteId === undefined) return;
    const controller = new AbortController();
    let busy = false;
    async function load() {
      if (busy || controller.signal.aborted) return;
      busy = true;
      try {
        const query = new URLSearchParams({ consolidado: String(consolidado) });
        if (usuarioAtendido !== undefined) query.set("usuarioAtendido", String(usuarioAtendido));
        const response = await apiFetch(`${API_URL}/api/analises/sincronizacao?${query}`, {
          credentials: "include", signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const rows = await response.json() as Saude[];
        if (!Array.isArray(rows) || (!consolidado && rows.some(row => row.clienteId !== clienteId))) throw new Error();
        if (!controller.signal.aborted) {
          setSnapshot({ key, rows, em: Date.now(), erro: false });
          setNow(Date.now());
        }
      } catch {
        if (!controller.signal.aborted) setSnapshot(previous => ({
          key, rows: previous?.key === key ? previous.rows : [],
          em: previous?.key === key ? previous.em : Date.now(), erro: true,
        }));
      } finally { busy = false; }
    }
    void load();
    const timer = window.setInterval(() => { setNow(Date.now()); void load(); }, 60000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [key, consolidado, usuarioAtendido, clienteId]);

  const current = snapshot?.key === key ? snapshot : null;
  const rows = current?.rows ?? [];
  const conectadas = rows.filter(row => row.conectada);
  const seconds = (row: Saude) => row.idadeSegundos === null ? null
    : row.idadeSegundos + Math.max(0, Math.floor((now - (current?.em ?? now)) / 1000));
  const atrasadas = conectadas.filter(row => { const s = seconds(row); return s !== null && s > 86400; });
  const semAtualizacao = conectadas.some(row => seconds(row) === null);
  const pendencias = conectadas.reduce((sum, row) => sum + row.pendencias, 0);
  const divergente = conectadas.some(row => row.conferencia === "DIVERGENTE");
  const repetidas = consolidado && conectadas.some((row, i) => row.empresaExternaId &&
    conectadas.some((other, j) => i !== j && row.empresaExternaId === other.empresaExternaId));
  const avisos: string[] = [];
  if (current?.erro) avisos.push("Não foi possível confirmar a atualização dos dados neste momento.");
  if (repetidas) avisos.push("Há empresas nesta seleção que compartilham a mesma origem de dados. Revise a consolidação para evitar valores duplicados.");
  if (atrasadas.length) avisos.push(consolidado
    ? "Os dados de parte das empresas estão sem atualização automática há mais de 24 horas."
    : "Os dados estão sem atualização automática há mais de 24 horas.");
  if (semAtualizacao) avisos.push(consolidado
    ? "A primeira atualização automática ainda não foi concluída para parte das empresas."
    : "A primeira atualização automática ainda não foi concluída.");
  if (pendencias > 0) avisos.push("Há atualizações que precisam de revisão pelo responsável pelos dados.");
  if (divergente) avisos.push("A conferência dos dados encontrou diferenças que precisam de revisão.");

  // Financial pages show meaningful notices only. Missing integration is not a financial error.
  if (!detalhes) {
    if (!avisos.length) return null;
    return <aside className="sync-health sync-health-warning" role="status" aria-label="Avisos sobre os dados">
      {avisos.map(aviso => <p key={aviso}>{aviso}</p>)}
    </aside>;
  }
  if (!rows.length && !current?.erro) return null;
  return <section className="sync-health" aria-label={"Atualização e conferência dos dados"}>
    <h3>{"Atualização e conferência"}</h3>
    {nomeEmpresa && <p><strong>{nomeEmpresa}</strong></p>}
    {avisos.map(aviso => <p className="sync-health-warning" key={aviso}>{aviso}</p>)}
    {rows.map(row => {
      let mensal: Linha[] = [];
      try {
        const parsed: unknown = JSON.parse(row.conferenciaMensal ?? "[]");
        if (Array.isArray(parsed)) mensal = parsed as Linha[];
      } catch { /* The summary remains available if its report cannot be read. */ }
      return <div key={row.clienteId}>
        <p>{row.conectada ? idade(seconds(row)) : "Sem integração automática cadastrada. Dados importados por arquivo continuam disponíveis."}</p>
        {row.pendencias > 0 && <p>{row.pendencias === 1
          ? "Uma atualização aguarda revisão."
          : `${row.pendencias} atualizações aguardam revisão.`}</p>}
        {row.conectada && !row.identidadeConfirmada && <p>{"Confira e confirme a empresa na seção Conexão Conta Azul."}</p>}
        {row.conectada && <details>
          <summary>{rotulos[row.conferencia] ?? rotulos.SEM_CONFERENCIA}</summary>
          <p>{"Comparação por mês de vencimento e tipo, no encerramento da coleta. Não representa conciliação com o extrato bancário."}</p>
          {row.conferidoEm && <p>{"Verificação em "}{new Date(row.conferidoEm).toLocaleString("pt-BR")}.</p>}
          {mensal.length > 0 && <>
            <p>{"Deslize a tabela para consultar todas as colunas."}</p>
            <div className="sync-health-scroll" tabIndex={0} role="region" aria-label={"Conferência mensal"}>
              <table><thead><tr>
                <th>{"Mês"}</th><th>Tipo</th><th>Quantidade: origem / FinVista</th>
                <th>{"Total líquido: origem / FinVista"}</th><th>Pago: origem / FinVista</th><th>Aberto: origem / FinVista</th>
              </tr></thead><tbody>{mensal.map(line => <tr key={`${line.mes}:${line.tipo}`}>
                <td>{line.mes}</td><td>{line.tipo}</td><td>{line.quantidadeApi} / {line.quantidadeBanco}</td>
                <td>{dinheiro(line.totalApi)} / {dinheiro(line.totalBanco)}</td>
                <td>{dinheiro(line.pagoApi)} / {dinheiro(line.pagoBanco)}</td>
                <td>{dinheiro(line.abertoApi)} / {dinheiro(line.abertoBanco)}</td>
              </tr>)}</tbody></table>
            </div>
          </>}
        </details>}
      </div>;
    })}
  </section>;
}
