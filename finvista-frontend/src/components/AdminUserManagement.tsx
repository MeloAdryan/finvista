import {
  AdminDialog,
  AdminIcon,
  AdminRowMenu,
  AdminOrder,
  AdminPagination,
  AdminStatus,
} from "./AdminUi";
import {
  userMatches,
  belongsTo,
  sortDirectory,
  directoryPage,
  modificationLabel,
  initial,
} from "../services/adminDirectory";
import { useState, type FormEvent } from "react";
import {
  atualizarUsuarioAdmin,
  excluirUsuarioAdmin,
  type AdminUser,
} from "../services/adminRegistrationService";
import type { Cliente } from "../services/clientService";

type Props = {
  empresas: Cliente[];
  usuarios: AdminUser[];
  ocupado: boolean;
  usuarioAtualId?: number;
  aoOcupar: (v: boolean) => void;
  aoAtualizar: (u: AdminUser) => void;
  aoRecarregar: () => void;
};
export default function AdminUserManagement({
  usuarios,
  empresas,
  ocupado,
  usuarioAtualId,
  aoOcupar,
  aoAtualizar,
  aoRecarregar,
}: Props) {
  const [ordem, setOrdem] = useState("AZ");
  const [busca, setBusca] = useState("");
  const [perfilFiltro, setPerfilFiltro] = useState("");
  const [empresaFiltro, setEmpresaFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [pagina, setPagina] = useState(0);
  const [statusAlvo, setStatusAlvo] = useState<AdminUser | null>(null);
  const filtrados = sortDirectory(
    usuarios.filter(
      (u) =>
        userMatches(u, busca) &&
        (!perfilFiltro || u.perfil === perfilFiltro) &&
        belongsTo(u, empresaFiltro) &&
        (!statusFiltro || String(u.ativo) === statusFiltro),
    ),
    ordem,
  );
  const page = directoryPage(filtrados, pagina);
  const adminsAtivos = usuarios.filter(
    (u) => u.perfil === "ADMIN" && u.ativo,
  ).length;
  const protegido = (u: AdminUser) =>
    u.id === usuarioAtualId ||
    (u.perfil === "ADMIN" && u.ativo && adminsAtivos <= 1);
  const [original, setOriginal] = useState<AdminUser | null>(null),
    [remover, setRemover] = useState<AdminUser | null>(null);
  const [nome, setNome] = useState(""),
    [email, setEmail] = useState(""),
    [ativo, setAtivo] = useState(true),
    [reset, setReset] = useState(false),
    [senha, setSenha] = useState(""),
    [confirmar, setConfirmar] = useState(""),
    [confirmou, setConfirmou] = useState(false),
    [textoExclusao, setTextoExclusao] = useState(""),
    [erro, setErro] = useState(""),
    [sucesso, setSucesso] = useState("");
  const [empresasAdicionais, setEmpresasAdicionais] = useState<number[]>([]);
  function fechar() {
    setOriginal(null);
    setRemover(null);
    setSenha("");
    setConfirmar("");
    setReset(false);
    setConfirmou(false);
    setTextoExclusao("");
  }
  function editar(u: AdminUser) {
    fechar();
    setOriginal({ ...u });
    setNome(u.nome);
    setEmail(u.email);
    setAtivo(u.ativo);
    setEmpresasAdicionais(u.empresasAdicionais ?? []);
    setErro("");
    setSucesso("");
  }
  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!original || ocupado) return;
    setErro("");
    setSucesso("");
    if (!original.revisao) {
      setErro("Atualize a lista após publicar o backend desta atualização.");
      return;
    }
    if (
      reset &&
      (senha.length < 8 ||
        new TextEncoder().encode(senha).length > 72 ||
        senha !== confirmar)
    ) {
      setErro(
        "Confira a senha e a confirmação; use pelo menos 8 caracteres e até 72 bytes em UTF-8.",
      );
      return;
    }
    if (original.ativo && !ativo && !confirmou) {
      setErro("Confirme a desativação do acesso.");
      return;
    }
    aoOcupar(true);
    try {
      const result = await atualizarUsuarioAdmin(
        original,
        nome.trim(),
        email.trim(),
        ativo,
        reset ? senha : null,
        reset ? confirmar : null,
        empresasAdicionais,
      );
      aoAtualizar(result);
      setSucesso(
        "Usuário atualizado. Alterações de e-mail, senha, status ou vínculos exigem novo login nas sessões anteriores.",
      );
      fechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      aoOcupar(false);
    }
  }
  async function excluir(e: FormEvent) {
    e.preventDefault();
    if (!remover || ocupado || textoExclusao !== remover.email) return;
    aoOcupar(true);
    setErro("");
    try {
      await excluirUsuarioAdmin(remover);
      fechar();
      setSucesso("Usuário sem vínculos excluído.");
      aoRecarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível excluir.");
    } finally {
      aoOcupar(false);
    }
  }
  async function mudarStatus(e: FormEvent) {
    e.preventDefault();
    if (!statusAlvo || ocupado || protegido(statusAlvo) || !statusAlvo.revisao)
      return;
    aoOcupar(true);
    setErro("");
    setSucesso("");
    try {
      const result = await atualizarUsuarioAdmin(
        statusAlvo,
        statusAlvo.nome,
        statusAlvo.email,
        !statusAlvo.ativo,
        null,
        null,
        statusAlvo.empresasAdicionais,
      );
      aoAtualizar(result);
      setStatusAlvo(null);
      setSucesso(`Acesso ${result.ativo ? "reativado" : "desativado"}.`);
    } catch (e) {
      setErro(
        e instanceof Error ? e.message : "Não foi possível alterar o acesso.",
      );
    } finally {
      aoOcupar(false);
    }
  }
  return (
    <section className="ad-directory" aria-label="Usuários cadastrados">
      <div className="ad-toolbar">
        <label className="ad-search">
          <AdminIcon name="search" />
          <input
            type="search"
            aria-label="Buscar usuário por nome ou e-mail"
            placeholder="Buscar por nome ou e-mail"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setPagina(0);
            }}
          />
        </label>
        <label className="ad-desktop-filter">
          Perfil
          <select
            value={perfilFiltro}
            onChange={(e) => {
              setPerfilFiltro(e.target.value);
              setPagina(0);
            }}
          >
            <option value="">Todos</option>
            <option value="ADMIN">Administrador</option>
            <option value="CLIENTE">Cliente</option>
          </select>
        </label>
        <label className="ad-company-filter">
          Empresa
          <select
            value={empresaFiltro}
            onChange={(e) => {
              setEmpresaFiltro(e.target.value);
              setPagina(0);
            }}
          >
            <option value="">Todas</option>
            {empresas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="ad-desktop-filter">
          Status
          <select
            value={statusFiltro}
            onChange={(e) => {
              setStatusFiltro(e.target.value);
              setPagina(0);
            }}
          >
            <option value="">Todos</option>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
          </select>
        </label>
        <AdminOrder
          value={ordem}
          onChange={(v) => {
            setOrdem(v);
            setPagina(0);
          }}
        />
        <button
          type="button"
          className="ad-icon-button"
          disabled={ocupado}
          aria-label="Atualizar lista de usuários"
          onClick={aoRecarregar}
        >
          <AdminIcon name="refresh" />
        </button>
      </div>
      <div className="ad-chips" aria-label="Filtros de usuários">
        <button
          type="button"
          aria-pressed={!perfilFiltro && !statusFiltro}
          onClick={() => {
            setPerfilFiltro("");
            setStatusFiltro("");
            setPagina(0);
          }}
        >
          Todos
        </button>
        {["ADMIN", "CLIENTE"].map((v) => (
          <button
            type="button"
            key={v}
            aria-pressed={perfilFiltro === v}
            onClick={() => {
              setPerfilFiltro(perfilFiltro === v ? "" : v);
              setPagina(0);
            }}
          >
            {v === "ADMIN" ? "Administradores" : "Clientes"}
          </button>
        ))}
        {[
          { v: "true", n: "Ativos" },
          { v: "false", n: "Inativos" },
        ].map((o) => (
          <button
            type="button"
            key={o.v}
            aria-pressed={statusFiltro === o.v}
            onClick={() => {
              setStatusFiltro(statusFiltro === o.v ? "" : o.v);
              setPagina(0);
            }}
          >
            {o.n}
          </button>
        ))}
      </div>
      <p className="ad-note">
        O perfil e a empresa principal são preservados na edição. Usuários com
        histórico podem ser desativados.
      </p>
      {erro && !original && !remover && !statusAlvo && (
        <p role="alert" className="ad-error">
          {erro}
        </p>
      )}
      {sucesso && (
        <p role="status" className="ad-success">
          {sucesso}
        </p>
      )}
      <table className="ad-table ad-users">
        <thead>
          <tr>
            <th scope="col">Usuário</th>
            <th scope="col">Perfil</th>
            <th scope="col">Empresa</th>
            <th scope="col">Status</th>
            <th scope="col">Última modificação</th>
            <th scope="col">Ações</th>
          </tr>
        </thead>
        <tbody>
          {page.rows.map((u) => (
            <tr key={u.id}>
              <td className="ad-identity">
                <span className="ad-avatar ad-round" aria-hidden="true">
                  {initial(u.nome)}
                </span>
                <div>
                  <strong>{u.nome}</strong>
                  <small>{u.email}</small>
                </div>
              </td>
              <td data-label="Perfil">
                <span
                  className={`ad-pill ${u.perfil === "ADMIN" ? "ad-admin" : "ad-essential"}`}
                >
                  {u.perfil}
                </span>
              </td>
              <td data-label="Empresa">
                <strong className="ad-company-name">
                  {u.clienteNome ??
                    (u.perfil === "ADMIN"
                      ? "Carteira de clientes"
                      : "Sem vínculo")}
                </strong>
                {u.clienteId != null && <small>ID #{u.clienteId}</small>}
                {!!u.empresasAdicionais?.length && (
                  <small
                    title={u.empresasAdicionais
                      .map(
                        (id) =>
                          empresas.find((c) => c.id === id)?.nome ?? `#${id}`,
                      )
                      .join(", ")}
                  >
                    +{u.empresasAdicionais.length} empresa(s) vinculada(s)
                  </small>
                )}
              </td>
              <td data-label="Status">
                <AdminStatus active={u.ativo} />
              </td>
              <td data-label="Modificado" className="ad-modified">
                {modificationLabel(u.dataModificacao)}
              </td>
              <td className="ad-row-actions">
                <button
                  type="button"
                  disabled={ocupado}
                  aria-label={`Editar usuário ${u.nome}`}
                  onClick={() => editar(u)}
                >
                  <AdminIcon name="edit" />
                  Editar
                </button>
                <AdminRowMenu
                  label={`Mais ações de ${u.nome}`}
                  disabled={ocupado}
                >
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => editar(u)}
                  >
                    <AdminIcon name="edit" />
                    Editar acesso
                  </button>
                  <button
                    type="button"
                    disabled={ocupado || protegido(u) || !u.revisao}
                    onClick={() => {
                      setErro("");
                      setSucesso("");
                      setStatusAlvo({ ...u });
                    }}
                  >
                    <AdminIcon name="ban" />
                    {u.ativo ? "Desativar" : "Reativar"} acesso
                  </button>
                  <hr />
                  <button
                    type="button"
                    className="ad-destructive"
                    disabled={ocupado || protegido(u) || !u.revisao}
                    onClick={() => {
                      fechar();
                      setRemover({ ...u });
                      setErro("");
                      setSucesso("");
                    }}
                  >
                    <AdminIcon name="trash" />
                    Excluir usuário
                  </button>
                </AdminRowMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!filtrados.length && (
        <p className="ad-empty">
          {usuarios.length
            ? "Nenhum usuário corresponde aos filtros."
            : "Nenhum usuário cadastrado."}
        </p>
      )}
      <AdminPagination
        {...page}
        kind="usuários"
        disabled={ocupado}
        onChange={setPagina}
      />
      {original && (
        <AdminDialog
          drawer
          title="Editar acesso"
          subtitle={original.nome}
          busy={ocupado}
          onClose={() => {
            fechar();
            setErro("");
          }}
        >
          {erro && (
            <p role="alert" className="ad-error">
              {erro}
            </p>
          )}
          <form className="ad-form" onSubmit={(e) => void salvar(e)}>
            <p>
              Perfil: {original.perfil} · Empresa:{" "}
              {original.clienteNome ?? "Carteira de clientes"}
              {original.clienteId != null ? ` · #${original.clienteId}` : ""}
            </p>
            {
              <fieldset className="ad-company-links" disabled={ocupado}>
                <legend>Empresas vinculadas ao seletor</legend>
                {original.clienteId != null && (
                  <div className="ad-note">
                    <strong>
                      {original.clienteNome ?? `Empresa #${original.clienteId}`}
                    </strong>
                    <span>
                      Empresa principal
                      {empresas.some(
                        (empresa) =>
                          empresa.id === original.clienteId && !empresa.ativo,
                      )
                        ? " · Inativa"
                        : ""}
                    </span>
                  </div>
                )}
                {empresas
                  .filter(
                    (empresa) =>
                      empresa.id !== original.clienteId &&
                      (empresa.ativo ||
                        empresasAdicionais.includes(empresa.id)),
                  )
                  .map((empresa) => (
                    <label key={empresa.id} className="ad-check">
                      <input
                        type="checkbox"
                        checked={empresasAdicionais.includes(empresa.id)}
                        onChange={(event) => {
                          const marcado = event.target.checked;
                          setEmpresasAdicionais((ids) =>
                            marcado
                              ? [...ids, empresa.id]
                              : ids.filter((id) => id !== empresa.id),
                          );
                        }}
                      />
                      <span>
                        {empresa.nome}
                        {empresa.ativo ? "" : " (inativa)"}
                      </span>
                    </label>
                  ))}
              </fieldset>
            }
            <label>
              Nome
              <input
                required
                maxLength={120}
                value={nome}
                disabled={ocupado}
                onChange={(e) => setNome(e.target.value)}
              />
            </label>
            <label>
              E-mail de acesso
              <input
                required
                type="email"
                maxLength={180}
                autoComplete="off"
                value={email}
                disabled={ocupado}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Status
              <select
                value={ativo ? "ativo" : "inativo"}
                disabled={ocupado || protegido(original)}
                onChange={(e) => setAtivo(e.target.value === "ativo")}
              >
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </label>
            {original.ativo && !ativo && (
              <label className="ad-check">
                <input
                  type="checkbox"
                  required
                  checked={confirmou}
                  disabled={ocupado}
                  onChange={(e) => setConfirmou(e.target.checked)}
                />
                Confirmo a desativação do acesso deste usuário
              </label>
            )}
            <label className="ad-check">
              <input
                type="checkbox"
                checked={reset}
                disabled={ocupado}
                onChange={(e) => {
                  setReset(e.target.checked);
                  setSenha("");
                  setConfirmar("");
                }}
              />
              Redefinir a senha
            </label>
            {reset && (
              <>
                <label>
                  Nova senha
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={senha}
                    disabled={ocupado}
                    onChange={(e) => setSenha(e.target.value)}
                  />
                </label>
                <label>
                  Confirmar nova senha
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={72}
                    value={confirmar}
                    disabled={ocupado}
                    onChange={(e) => setConfirmar(e.target.value)}
                  />
                </label>
                <p>
                  Use pelo menos 8 caracteres, até 72 bytes em UTF-8. As sessões
                  anteriores precisarão entrar novamente.
                </p>
              </>
            )}
            <button
              type="submit"
              className="ad-primary"
              disabled={ocupado || !original.revisao}
            >
              Salvar acesso
            </button>
            <button type="button" disabled={ocupado} onClick={fechar}>
              Cancelar
            </button>
          </form>
        </AdminDialog>
      )}
      {remover && (
        <AdminDialog
          alert
          title={`Excluir ${remover.nome}?`}
          busy={ocupado}
          onClose={() => {
            fechar();
            setErro("");
          }}
        >
          {erro && (
            <p role="alert" className="ad-error">
              {erro}
            </p>
          )}
          <form className="ad-form" onSubmit={(e) => void excluir(e)}>
            <p>
              A exclusão é definitiva e só é permitida sem histórico ou
              vínculos. Digite o e-mail {remover.email} para confirmar.
            </p>
            <label>
              Confirmar e-mail
              <input
                value={textoExclusao}
                disabled={ocupado}
                onChange={(e) => setTextoExclusao(e.target.value)}
                autoComplete="off"
              />
            </label>
            <button
              type="submit"
              className="ad-danger-button"
              disabled={
                ocupado ||
                protegido(remover) ||
                !remover.revisao ||
                textoExclusao !== remover.email
              }
            >
              Confirmar exclusão
            </button>
            <button type="button" disabled={ocupado} onClick={fechar}>
              Cancelar
            </button>
          </form>
        </AdminDialog>
      )}
      {statusAlvo && (
        <AdminDialog
          alert
          title={`${statusAlvo.ativo ? "Desativar" : "Reativar"} acesso de ${statusAlvo.nome}?`}
          busy={ocupado}
          onClose={() => {
            setStatusAlvo(null);
            setErro("");
          }}
        >
          <form className="ad-form" onSubmit={(e) => void mudarStatus(e)}>
            <p>
              {statusAlvo.ativo
                ? "O usuário deixará de entrar no sistema. Seu cadastro, histórico e vínculos serão preservados."
                : "O usuário poderá entrar novamente com os vínculos e permissões atuais."}
            </p>
            {erro && (
              <p role="alert" className="ad-error">
                {erro}
              </p>
            )}
            <div className="ad-form-actions">
              <button
                type="button"
                disabled={ocupado}
                onClick={() => {
                  setStatusAlvo(null);
                  setErro("");
                }}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="ad-primary"
                disabled={
                  ocupado || protegido(statusAlvo) || !statusAlvo.revisao
                }
              >
                {ocupado
                  ? "Salvando…"
                  : statusAlvo.ativo
                    ? "Desativar acesso"
                    : "Reativar acesso"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
    </section>
  );
}
