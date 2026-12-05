import { useEffect, useState, type FormEvent } from "react";
import type { Cliente } from "../services/clientService";
import { AdminDialog, AdminIcon } from "./AdminUi";
import AdminUserManagement from "./AdminUserManagement";
import AdminClientManagement from "./AdminClientManagement";
import {
  criarEmpresa,
  criarUsuarioAdmin,
  listarUsuariosAdmin,
  listarEmpresasAdmin,
  type AdminUser,
  type NewUser,
} from "../services/adminRegistrationService";
import "../styles/admin-registration.css";
const vazio: NewUser = {
  nome: "",
  email: "",
  senha: "",
  perfil: "CLIENTE",
  clienteId: null,
};
export default function AdminRegistration({
  onVoltar,
  textoVoltar = "Voltar à seleção de clientes",
  usuarioAtualId,
}: {
  onVoltar: () => void;
  textoVoltar?: string;
  usuarioAtualId?: number;
}) {
  const [tab, setTab] = useState<"empresas" | "usuarios">("empresas");
  const [drawer, setDrawer] = useState<"empresa" | "usuario" | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [clientes, setClientes] = useState<Cliente[]>([]),
    [usuarios, setUsuarios] = useState<AdminUser[]>([]);
  const [planoEmpresa, setPlanoEmpresa] = useState<"ESSENCIAL" | "PREMIUM">(
    "ESSENCIAL",
  );
  const [nomeEmpresa, setNomeEmpresa] = useState(""),
    [form, setForm] = useState<NewUser>({ ...vazio });
  const [carregando, setCarregando] = useState(true),
    [salvando, setSalvando] = useState(false),
    [erro, setErro] = useState(""),
    [sucesso, setSucesso] = useState(""),
    [revisao, setRevisao] = useState(0);
  useEffect(() => {
    let vivo = true;
    Promise.all([listarEmpresasAdmin(), listarUsuariosAdmin()])
      .then(([c, u]) => {
        if (vivo) {
          setClientes(c);
          setUsuarios(u);
          setErro("");
        }
      })
      .catch((e) => {
        if (vivo)
          setErro(
            e instanceof Error
              ? e.message
              : "Não foi possível carregar os cadastros.",
          );
      })
      .finally(() => {
        if (vivo) setCarregando(false);
      });
    return () => {
      vivo = false;
    };
  }, [revisao]);
  async function empresa(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setSucesso("");
    setSalvando(true);
    try {
      const c = await criarEmpresa(nomeEmpresa.trim(), planoEmpresa);
      setClientes((v) =>
        [...v, c].sort((a, b) => a.nome.localeCompare(b.nome)),
      );
      setDrawer(null);
      setTab("empresas");
      setNomeEmpresa("");
      setPlanoEmpresa("ESSENCIAL");
      setForm((v) => ({ ...v, perfil: "CLIENTE", clienteId: c.id }));
      setSucesso(
        `Empresa ${c.nome} cadastrada. Você já pode criar o usuário vinculado.`,
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha no cadastro.");
    } finally {
      setSalvando(false);
    }
  }
  async function usuario(e: FormEvent) {
    e.preventDefault();
    setErro("");
    setSucesso("");
    if (form.perfil === "CLIENTE" && !form.clienteId) {
      setErro("Escolha a empresa do usuário.");
      return;
    }
    if (new TextEncoder().encode(form.senha).length > 72) {
      setErro("A senha deve ter até 72 bytes em UTF-8.");
      return;
    }
    setSalvando(true);
    try {
      const u = await criarUsuarioAdmin({
        ...form,
        nome: form.nome.trim(),
        email: form.email.trim(),
        clienteId: form.perfil === "ADMIN" ? null : form.clienteId,
      });
      setUsuarios((v) =>
        [...v, u].sort((a, b) => a.nome.localeCompare(b.nome)),
      );
      setDrawer(null);
      setTab("usuarios");
      setShowPassword(false);
      setForm({ ...vazio });
      setSucesso(
        `Usuário ${u.nome} cadastrado. Ele já pode entrar com o e-mail e a senha definidos.`,
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha no cadastro.");
    } finally {
      setSalvando(false);
    }
  }
  return (
    <main className="ad-page">
      <header className="ad-page-header">
        <div>
          <span className="ad-eyebrow">ADMINISTRAÇÃO</span>
          <h1>Clientes e usuários</h1>
          <p>Cadastre empresas e vincule os acessos à empresa correta.</p>
        </div>
        <div className="ad-header-actions">
          <button
            type="button"
            disabled={salvando || carregando}
            onClick={() => {
              setErro("");
              setDrawer("empresa");
            }}
          >
            <AdminIcon name="plus" />
            Nova empresa
          </button>
          <button
            type="button"
            className="ad-primary"
            disabled={salvando || carregando}
            onClick={() => {
              setErro("");
              setDrawer("usuario");
            }}
          >
            <AdminIcon name="plus" />
            Novo usuário
          </button>
        </div>
      </header>
      <div
        className="ad-tabs"
        role="tablist"
        aria-label="Cadastros"
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
            e.preventDefault();
            const next =
              e.key === "Home"
                ? "empresas"
                : e.key === "End"
                  ? "usuarios"
                  : tab === "empresas"
                    ? "usuarios"
                    : "empresas";
            setTab(next);
            document.getElementById(`ad-tab-${next}`)?.focus();
          }
        }}
      >
        <button
          id="ad-tab-empresas"
          type="button"
          role="tab"
          aria-selected={tab === "empresas"}
          aria-controls="ad-panel-empresas"
          tabIndex={tab === "empresas" ? 0 : -1}
          disabled={salvando}
          onClick={() => setTab("empresas")}
        >
          Empresas <span>{clientes.length}</span>
        </button>
        <button
          id="ad-tab-usuarios"
          type="button"
          role="tab"
          aria-selected={tab === "usuarios"}
          aria-controls="ad-panel-usuarios"
          tabIndex={tab === "usuarios" ? 0 : -1}
          disabled={salvando}
          onClick={() => setTab("usuarios")}
        >
          Usuários <span>{usuarios.length}</span>
        </button>
      </div>
      {erro && !drawer && (
        <div role="alert" className="ad-error">
          {erro}
          <button
            type="button"
            disabled={salvando}
            onClick={() => {
              setCarregando(true);
              setRevisao((v) => v + 1);
            }}
          >
            Atualizar listagens
          </button>
        </div>
      )}
      {sucesso && (
        <p role="status" className="ad-success">
          {sucesso}
        </p>
      )}
      {carregando && !clientes.length && !usuarios.length ? (
        <p role="status" className="ad-loading">
          Carregando cadastros…
        </p>
      ) : (
        <>
          <div
            id="ad-panel-empresas"
            role="tabpanel"
            aria-labelledby="ad-tab-empresas"
            hidden={tab !== "empresas"}
          >
            <AdminClientManagement
              empresas={clientes}
              ocupado={salvando || carregando}
              aoOcupar={setSalvando}
              aoRecarregar={() => {
                setCarregando(true);
                setRevisao((v) => v + 1);
              }}
              aoAtualizar={(empresa) => {
                setClientes((v) =>
                  v
                    .map((c) => (c.id === empresa.id ? empresa : c))
                    .sort((a, b) => a.nome.localeCompare(b.nome)),
                );
                setUsuarios((v) =>
                  v.map((u) =>
                    u.clienteId === empresa.id
                      ? { ...u, clienteNome: empresa.nome }
                      : u,
                  ),
                );
                if (!empresa.ativo)
                  setForm((v) =>
                    v.clienteId === empresa.id ? { ...v, clienteId: null } : v,
                  );
              }}
            />
          </div>
          <div
            id="ad-panel-usuarios"
            role="tabpanel"
            aria-labelledby="ad-tab-usuarios"
            hidden={tab !== "usuarios"}
          >
            <AdminUserManagement
              usuarios={usuarios}
              empresas={clientes}
              ocupado={salvando || carregando}
              usuarioAtualId={usuarioAtualId}
              aoOcupar={setSalvando}
              aoAtualizar={(u) =>
                setUsuarios((v) =>
                  v
                    .map((x) => (x.id === u.id ? u : x))
                    .sort((a, b) => a.nome.localeCompare(b.nome)),
                )
              }
              aoRecarregar={() => {
                setCarregando(true);
                setRevisao((v) => v + 1);
              }}
            />{" "}
          </div>
        </>
      )}
      {drawer === "empresa" && (
        <AdminDialog
          drawer
          title="Nova empresa"
          subtitle="Cadastre a empresa e defina o plano de acesso."
          busy={salvando}
          onClose={() => {
            setDrawer(null);
            setErro("");
          }}
        >
          {erro && (
            <p role="alert" className="ad-error">
              {erro}
            </p>
          )}
          <fieldset disabled={salvando} className="ad-form-fields">
            <form className="ad-form" onSubmit={(e) => void empresa(e)}>
              <label>
                Nome da empresa
                <input
                  required
                  maxLength={150}
                  value={nomeEmpresa}
                  onChange={(e) => setNomeEmpresa(e.target.value)}
                />
              </label>
              <label>
                Plano da empresa
                <select
                  value={planoEmpresa}
                  disabled={salvando}
                  onChange={(e) =>
                    setPlanoEmpresa(e.target.value as "ESSENCIAL" | "PREMIUM")
                  }
                >
                  <option value="ESSENCIAL">Essencial · Análise e Metas</option>
                  <option value="PREMIUM">Premium · Todos os módulos</option>
                </select>
              </label>
              <button className="ad-primary" disabled={salvando} type="submit">
                {salvando ? "Aguarde..." : "Cadastrar empresa"}
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={() => {
                  setDrawer(null);
                  setErro("");
                  setForm((v) => ({ ...v, senha: "" }));
                  setShowPassword(false);
                }}
              >
                Cancelar
              </button>
            </form>
          </fieldset>
        </AdminDialog>
      )}
      {drawer === "usuario" && (
        <AdminDialog
          drawer
          title="Novo usuário"
          subtitle="Defina quem acessa e a qual empresa."
          busy={salvando}
          onClose={() => {
            setDrawer(null);
            setErro("");
            setForm((v) => ({ ...v, senha: "" }));
            setShowPassword(false);
          }}
        >
          {erro && (
            <p role="alert" className="ad-error">
              {erro}
            </p>
          )}
          <fieldset disabled={salvando} className="ad-form-fields">
            <form className="ad-form" onSubmit={(e) => void usuario(e)}>
              <label>
                Nome
                <input
                  required
                  maxLength={120}
                  autoComplete="name"
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                />
              </label>
              <label>
                E-mail
                <input
                  required
                  type="email"
                  maxLength={180}
                  autoComplete="off"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </label>
              <label>
                Senha inicial
                <input
                  required
                  type={showPassword ? "text" : "password"}
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                  value={form.senha}
                  onChange={(e) => setForm({ ...form, senha: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="ad-password-toggle"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Ocultar senha" : "Mostrar senha"}
              </button>
              <fieldset className="ad-role-picker">
                <legend>Perfil *</legend>
                <div>
                  <label>
                    <input
                      type="radio"
                      name="new-user-role"
                      checked={form.perfil === "CLIENTE"}
                      onChange={() =>
                        setForm((v) => ({
                          ...v,
                          perfil: "CLIENTE",
                          clienteId: null,
                        }))
                      }
                    />
                    <span>
                      <strong>Cliente</strong>
                      <small>Acesso à empresa vinculada</small>
                    </span>
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="new-user-role"
                      checked={form.perfil === "ADMIN"}
                      onChange={() =>
                        setForm((v) => ({
                          ...v,
                          perfil: "ADMIN",
                          clienteId: null,
                        }))
                      }
                    />
                    <span>
                      <strong>Administrador</strong>
                      <small>Carteira de clientes</small>
                    </span>
                  </label>
                </div>
              </fieldset>
              {form.perfil === "CLIENTE" ? (
                <label>
                  Empresa
                  <select
                    required
                    value={form.clienteId ?? ""}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        clienteId: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                  >
                    <option value="">Selecione uma empresa</option>
                    {clientes
                      .filter((c) => c.ativo)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome} · #{c.id} ·{" "}
                          {c.plano === "ESSENCIAL" ? "Essencial" : "Premium"}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <p className="ar-admin-note">
                  Este perfil poderá acessar a carteira e cadastrar outros
                  usuários.
                </p>
              )}
              {form.perfil === "CLIENTE" && (
                <p>
                  O usuário recebe o acesso definido pelo plano da empresa
                  selecionada. Metas estão incluídas nos dois planos.
                </p>
              )}
              <button className="ad-primary" type="submit" disabled={salvando}>
                {salvando ? "Aguarde..." : "Cadastrar usuário"}
              </button>
              <button
                type="button"
                disabled={salvando}
                onClick={() => {
                  setDrawer(null);
                  setErro("");
                  setForm((v) => ({ ...v, senha: "" }));
                  setShowPassword(false);
                }}
              >
                Cancelar
              </button>
            </form>
          </fieldset>
        </AdminDialog>
      )}
      <button
        type="button"
        className="ad-return"
        disabled={salvando}
        onClick={onVoltar}
      >
        {textoVoltar}
      </button>
    </main>
  );
}
