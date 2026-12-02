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
  const ordenados = [...empresas].sort((a, b) => {
    const porNome = a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base", numeric: true });
    if (ordem === "AZ") return porNome || a.id - b.id;
    if (ordem === "ZA") return -porNome || a.id - b.id;
    if (!a.dataModificacao && !b.dataModificacao) return porNome || a.id - b.id;
    if (!a.dataModificacao) return 1;
    if (!b.dataModificacao) return -1;
    const diferenca = a.dataModificacao.localeCompare(b.dataModificacao);
    return (ordem === "RECENTES" ? -diferenca : diferenca) || porNome || a.id - b.id;
  });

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
  return (
    <section aria-labelledby="empresas-cadastradas">
      <h2 id="empresas-cadastradas">
        Empresas cadastradas ({empresas.length})
      </h2>
      <p>
        Empresas inativas permanecem cadastradas. A desativação bloqueia o
        acesso financeiro à empresa e preserva seus lançamentos.
      </p>
      <button type="button" disabled={ocupado} onClick={aoRecarregar}>
        Atualizar lista de empresas
      </button>
      {erro && (
        <p role="alert" className="ar-error">
          {erro}
        </p>
      )}
      {sucesso && (
        <p role="status" className="ar-success">
          {sucesso}
        </p>
      )}
      <label className="ar-list-order">
        Ordenar por
        <select value={ordem} onChange={(event) => setOrdem(event.target.value)}>
          <option value="AZ">Nome · A–Z</option>
          <option value="ZA">Nome · Z–A</option>
          <option value="RECENTES">Modificação · mais recentes</option>
          <option value="ANTIGOS">Modificação · mais antigas</option>
        </select>
      </label>
      <p>Cadastros sem data de modificação aparecem ao final da ordenação por data.</p>
      <div className="ar-table">
        <table>
          <thead>
            <tr>
              <th>Empresa</th>
              <th>ID</th>
              <th>Status</th>
              <th>Plano</th>
              <th>Última modificação</th>
              <th>Ação</th>
            </tr>
          </thead>
          <tbody>
            {ordenados.map((empresa) => (
              <tr key={empresa.id}>
                <td>{empresa.nome}</td>
                <td>#{empresa.id}</td>
                <td>{empresa.ativo ? "Ativa" : "Inativa"}</td>
                <td>{empresa.plano === "ESSENCIAL" ? "Essencial" : "Premium"}</td>
                <td>{empresa.dataModificacao
                  ? new Date(empresa.dataModificacao).toLocaleString("pt-BR")
                  : "Não registrada"}</td>
                <td>
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => editar(empresa)}
                    aria-label={`Editar empresa ${empresa.nome}`}
                  >
                    Editar
                  </button>
                  <button type="button" disabled={ocupado} onClick={()=>{setOriginal(null);setRemover({...empresa});setConfirmacao("");setErro("");setSucesso("");}}>Excluir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remover&&<form onSubmit={e=>void excluir(e)}><h3>Excluir empresa #{remover.id}</h3><p>Somente empresas sem usuários, dados, conexão ou histórico podem ser excluídas. Para preservar vínculos, use a desativação.</p><label>Digite {remover.nome} para confirmar<input value={confirmacao} disabled={ocupado} onChange={e=>setConfirmacao(e.target.value)} autoComplete="off"/></label><button type="submit" disabled={ocupado||confirmacao!==remover.nome}>Confirmar exclusão</button><button type="button" disabled={ocupado} onClick={()=>setRemover(null)}>Cancelar</button></form>}
      {!empresas.length && <p>Nenhuma empresa cadastrada.</p>}
      {original && (
        <form onSubmit={(event) => void salvar(event)}>
          <h3>Editar empresa #{original.id}</h3>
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
            <label className="ar-admin-note">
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
          <button type="submit" disabled={ocupado}>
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
        </form>
      )}
    </section>
  );
}
