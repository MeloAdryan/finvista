import {AdminDialog,AdminIcon,AdminRowMenu,AdminOrder,AdminPagination,AdminStatus,AdminPlan} from "./AdminUi";
import {companyMatches,sortDirectory,directoryPage,modificationLabel,initial} from "../services/adminDirectory";
import { useState, type FormEvent } from "react";
import type { Cliente } from "../services/clientService";
import { atualizarEmpresaAdmin, excluirEmpresaAdmin } from "../services/adminRegistrationService";

interface Props {
  empresas: Cliente[];
  ocupado: boolean;
  aoOcupar: (valor: boolean) => void;
  aoAtualizar: (empresa: Cliente) => void;
  aoRecarregar: () => void;
}

export default function AdminClientManagement({
  empresas,
  ocupado,
  aoOcupar,
  aoAtualizar,
  aoRecarregar,
}: Props) {
  const [ordem, setOrdem] = useState("AZ");
  const [busca,setBusca]=useState("");
  const [statusFiltro,setStatusFiltro]=useState("");
  const [planoFiltro,setPlanoFiltro]=useState("");
  const [pagina,setPagina]=useState(0);
  const [statusAlvo,setStatusAlvo]=useState<Cliente|null>(null);
  const filtrados=sortDirectory(empresas.filter(c=>companyMatches(c,busca)&&(!statusFiltro||String(c.ativo)===statusFiltro)&&(!planoFiltro||(c.plano??"PREMIUM")===planoFiltro)),ordem);
  const page=directoryPage(filtrados,pagina);
  const [remover,setRemover]=useState<Cliente|null>(null);
  const [confirmacao,setConfirmacao]=useState("");
  const [original, setOriginal] = useState<Cliente | null>(null);
  const [nome, setNome] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [plano, setPlano] = useState<"ESSENCIAL" | "PREMIUM">("PREMIUM");
  const [confirmou, setConfirmou] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  function editar(empresa: Cliente) {
    setRemover(null);
    setOriginal({ ...empresa });
    setNome(empresa.nome);
    setAtivo(empresa.ativo);
    setPlano(empresa.plano ?? "PREMIUM");
    setConfirmou(false);
    setErro("");
    setSucesso("");
  }

  async function salvar(event: FormEvent) {
    event.preventDefault();
    if (ocupado || !original) return;
    if (original.ativo && !ativo && !confirmou) {
      setErro("Confirme a desativação da empresa antes de salvar.");
      return;
    }
    aoOcupar(true);
    setErro("");
    setSucesso("");
    try {
      const resultado = await atualizarEmpresaAdmin(
        original,
        nome.trim(),
        ativo,
        plano,
      );
      aoAtualizar(resultado);
      setOriginal(null);
      setSucesso(
        `Cadastro de ${resultado.nome} atualizado. Status: ${resultado.ativo ? "ativo" : "inativo"}.`,
      );
    } catch (error) {
      setErro(
        error instanceof Error
          ? error.message
          : "Não foi possível alterar a empresa.",
      );
    } finally {
      aoOcupar(false);
    }
  }

  async function excluir(e:FormEvent){e.preventDefault();if(ocupado||!remover||confirmacao!==remover.nome)return;aoOcupar(true);setErro("");setSucesso("");try{await excluirEmpresaAdmin(remover);setRemover(null);setSucesso("Empresa sem vínculos excluída.");aoRecarregar();}catch(e){setErro(e instanceof Error?e.message:"Não foi possível excluir.");}finally{aoOcupar(false);}}
  async function mudarStatus(e:FormEvent){
    e.preventDefault();if(!statusAlvo||ocupado)return;aoOcupar(true);setErro("");setSucesso("");
    try{const result=await atualizarEmpresaAdmin(statusAlvo,statusAlvo.nome,!statusAlvo.ativo,statusAlvo.plano??"PREMIUM");aoAtualizar(result);setStatusAlvo(null);setSucesso(`Empresa ${result.ativo?"reativada":"desativada"}.`);}catch(e){setErro(e instanceof Error?e.message:"Não foi possível alterar o status.");}finally{aoOcupar(false);}
  }
  return <section className="ad-directory" aria-label="Empresas cadastradas">
    <div className="ad-toolbar"><label className="ad-search"><AdminIcon name="search"/><input aria-label="Buscar empresa por nome ou ID" type="search" placeholder="Buscar por nome ou ID" value={busca} onChange={e=>{setBusca(e.target.value);setPagina(0);}}/></label>
      <label className="ad-desktop-filter">Status<select value={statusFiltro} onChange={e=>{setStatusFiltro(e.target.value);setPagina(0);}}><option value="">Todos</option><option value="true">Ativas</option><option value="false">Inativas</option></select></label>
      <label className="ad-desktop-filter">Plano<select value={planoFiltro} onChange={e=>{setPlanoFiltro(e.target.value);setPagina(0);}}><option value="">Todos</option><option value="PREMIUM">Premium</option><option value="ESSENCIAL">Essencial</option></select></label>
      <AdminOrder value={ordem} onChange={v=>{setOrdem(v);setPagina(0);}}/><button type="button" className="ad-icon-button" aria-label="Atualizar lista de empresas" disabled={ocupado} onClick={aoRecarregar}><AdminIcon name="refresh"/></button>
    </div>
    <div className="ad-chips" aria-label="Filtros de empresas">
      <button type="button" aria-pressed={!statusFiltro&&!planoFiltro} onClick={()=>{setStatusFiltro("");setPlanoFiltro("");setPagina(0);}}>Todas</button>
      {[{v:"true",n:"Ativas"},{v:"false",n:"Inativas"}].map(o=><button key={o.v} type="button" aria-pressed={statusFiltro===o.v} onClick={()=>{setStatusFiltro(statusFiltro===o.v?"":o.v);setPagina(0);}}>{o.n}</button>)}
      {["PREMIUM","ESSENCIAL"].map(v=><button type="button" key={v} aria-pressed={planoFiltro===v} onClick={()=>{setPlanoFiltro(planoFiltro===v?"":v);setPagina(0);}}>{v==="PREMIUM"?"Premium":"Essencial"}</button>)}
    </div>
    <p className="ad-note">Empresas inativas continuam cadastradas: a desativação bloqueia o acesso financeiro e preserva os lançamentos.</p>
    {erro&&!original&&!remover&&!statusAlvo&&<p role="alert" className="ad-error">{erro}</p>}{sucesso&&<p role="status" className="ad-success">{sucesso}</p>}
    <table className="ad-table ad-companies"><thead><tr><th scope="col">Empresa</th><th scope="col">Status</th><th scope="col">Plano</th><th scope="col">Última modificação</th><th scope="col">Ações</th></tr></thead><tbody>
      {page.rows.map(c=><tr key={c.id}><td className="ad-identity"><span className="ad-avatar" aria-hidden="true">{initial(c.nome)}</span><div><strong>{c.nome}</strong><small>ID #{c.id}</small></div></td><td data-label="Status"><AdminStatus active={c.ativo} feminine/></td><td data-label="Plano"><AdminPlan plan={c.plano}/></td><td data-label="Modificada" className="ad-modified">{modificationLabel(c.dataModificacao)}</td>
      <td className="ad-row-actions"><button type="button" disabled={ocupado} onClick={()=>editar(c)} aria-label={`Editar empresa ${c.nome}`}><AdminIcon name="edit"/>Editar</button><AdminRowMenu label={`Mais ações de ${c.nome}`} disabled={ocupado}><button type="button" disabled={ocupado} onClick={()=>editar(c)}><AdminIcon name="edit"/>Editar empresa</button><button type="button" disabled={ocupado} onClick={()=>{setErro("");setSucesso("");setStatusAlvo({...c});}}><AdminIcon name="ban"/>{c.ativo?"Desativar":"Reativar"} empresa</button><hr/><button type="button" className="ad-destructive" disabled={ocupado} onClick={()=>{setOriginal(null);setRemover({...c});setConfirmacao("");setErro("");setSucesso("");}}><AdminIcon name="trash"/>Excluir empresa</button></AdminRowMenu></td></tr>)}
    </tbody></table>
    {!filtrados.length&&<p className="ad-empty">{empresas.length?"Nenhuma empresa corresponde aos filtros.":"Nenhuma empresa cadastrada."}</p>}
    <AdminPagination {...page} kind="empresas" disabled={ocupado} onChange={setPagina}/>
    {original&&<AdminDialog drawer title="Editar empresa" subtitle={`ID #${original.id} · Modificada: ${modificationLabel(original.dataModificacao)}`} busy={ocupado} onClose={()=>{setOriginal(null);setErro("");}}>{erro&&<p role="alert" className="ad-error">{erro}</p>}<form className="ad-form" onSubmit={(event) => void salvar(event)}>

          <label>
            Nome da empresa
            <input
              required
              maxLength={150}
              disabled={ocupado}
              value={nome}
              onChange={(event) => setNome(event.target.value)}
            />
          </label>
          <label>
            Status
            <select
              disabled={ocupado}
              value={ativo ? "ativo" : "inativo"}
              onChange={(event) => {
                setAtivo(event.target.value === "ativo");
                setConfirmou(false);
              }}
            >
              <option value="ativo">Ativa</option>
              <option value="inativo">Inativa</option>
            </select>
          </label>
          <label>Plano da empresa
            <select value={plano} disabled={ocupado} onChange={e=>setPlano(e.target.value as "ESSENCIAL" | "PREMIUM")}>
              <option value="ESSENCIAL">Essencial · Análise e Metas</option>
              <option value="PREMIUM">Premium · Todos os módulos</option>
            </select>
          </label>
          <p>Alterar o plano muda o acesso dos clientes vinculados. Os dados existentes são preservados.</p>
          {original.ativo && !ativo && (
            <label className="ad-note">
              <span>
                Ao desativar, os usuários vinculados deixam de acessar os dados
                financeiros dessa empresa. Os cadastros, lançamentos e conexões
                persistidas são preservados.
              </span>
              <select
                required
                disabled={ocupado}
                value={confirmou ? "sim" : ""}
                onChange={(event) => setConfirmou(event.target.value === "sim")}
              >
                <option value="">Confirme a desativação</option>
                <option value="sim">
                  Confirmo a desativação desta empresa
                </option>
              </select>
            </label>
          )}
          <button className="ad-primary" type="submit" disabled={ocupado}>
            {ocupado ? "Salvando…" : "Salvar alterações da empresa"}
          </button>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => {
              setOriginal(null);
              setErro("");
            }}
          >
            Cancelar edição
          </button>
        </form></AdminDialog>}
    {remover&&<AdminDialog alert title={`Excluir ${remover.nome}?`} busy={ocupado} onClose={()=>{setRemover(null);setErro("");}}>{erro&&<p role="alert" className="ad-error">{erro}</p>}<form className="ad-form" onSubmit={e=>void excluir(e)}><p>Somente empresas sem usuários, dados, conexão ou histórico podem ser excluídas. Para preservar vínculos, use a desativação.</p><label>Digite {remover.nome} para confirmar<input value={confirmacao} disabled={ocupado} onChange={e=>setConfirmacao(e.target.value)} autoComplete="off"/></label><button className="ad-danger-button" type="submit" disabled={ocupado||confirmacao!==remover.nome}>Confirmar exclusão</button><button type="button" disabled={ocupado} onClick={()=>setRemover(null)}>Cancelar</button></form></AdminDialog>}
    {statusAlvo&&<AdminDialog alert title={`${statusAlvo.ativo?"Desativar":"Reativar"} ${statusAlvo.nome}?`} busy={ocupado} onClose={()=>{setStatusAlvo(null);setErro("");}}><form className="ad-form" onSubmit={e=>void mudarStatus(e)}><p>{statusAlvo.ativo?"Os usuários vinculados deixam de acessar o financeiro desta empresa. Os lançamentos e o histórico serão preservados, e você poderá reativá-la depois.":"Os usuários vinculados voltarão a acessar esta empresa, conforme suas permissões."}</p>{erro&&<p role="alert" className="ad-error">{erro}</p>}<div className="ad-form-actions"><button type="button" disabled={ocupado} onClick={()=>{setStatusAlvo(null);setErro("");}}>Cancelar</button><button type="submit" className="ad-primary" disabled={ocupado}>{ocupado?"Salvando…":statusAlvo.ativo?"Desativar empresa":"Reativar empresa"}</button></div></form></AdminDialog>}
  </section>;
}
