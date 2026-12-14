import { useCompanyPlan } from "./hooks/useCompanyPlan";
import { PlanAccessContext } from "./contexts/planAccessContext";
import {
  PremiumLock,
  PremiumGate,
  PremiumMenuInfo,
} from "./components/PremiumAccess";
import "./styles/premium-access.css";
import VisualThemeToggle from "./components/VisualThemeToggle";
import FinancialCriteriaWorkspace from "./components/FinancialCriteriaWorkspace";
import marcaIcone from "./assets/brand-icon.svg";
import logoEscuro from "./assets/logo-skyline-escuro.svg";
import "./styles/brand-assets.css";
import { lazy, useCallback, useEffect, useRef, useState } from "react";

import { useLocation, useNavigate } from "react-router-dom";

import AnalysisPeriodProvider from "./contexts/AnalysisPeriodProvider";

import Login from "./pages/Login";
import LoadingScreen from "./components/splash/LoadingScreen";
import WelcomeScreen from "./components/splash/WelcomeScreen";

import ClientSelector from "./components/ClientSelector";

import {
  listarEmpresasVinculadas,
  obterClienteAtual,
  selecionarCliente,
  type Cliente,
} from "./services/clientService";

import {
  logout,
  obterUsuarioAtual,
  type AuthUser,
} from "./services/authService";

import {
  obterReferenciaFinanceira,
  type FinancialReference,
} from "./services/financialReferenceService";

import "./styles/app-layout.css";
import "./styles/shell-navigation.css";
import { useSidebarDrawer } from "./hooks/useSidebarDrawer";

import PageBoundary from "./components/PageBoundary";
import {
  lerEscopoEmpresas,
  salvarEscopoEmpresas,
} from "./services/companyScopeStorage";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const AlertCenter = lazy(() => import("./pages/AlertCenter"));
const SpendingGoals = lazy(() => import("./pages/SpendingGoals"));
const ImportData = lazy(() => import("./pages/ImportData"));
const TaxSimulation = lazy(() => import("./pages/TaxSimulation"));
const Projection = lazy(() => import("./pages/Projection"));
const CashFlow = lazy(() => import("./pages/CashFlow"));
const CostCenters = lazy(() => import("./pages/CostCenters"));
const Revenues = lazy(() => import("./pages/Revenues"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Budgets = lazy(() => import("./pages/Budgets"));
const GroupBudgets = lazy(() =>
  import("./pages/GroupPlanning").then((m) => ({ default: m.GroupBudgets })),
);
const GroupConference = lazy(() =>
  import("./pages/GroupPlanning").then((m) => ({ default: m.GroupConference })),
);
const FinancialControlCenter = lazy(
  () => import("./pages/FinancialControlCenter"),
);
const History = lazy(() => import("./pages/History"));
const AdminRegistration = lazy(() => import("./components/AdminRegistration"));

type PaginaAtiva =
  | "dashboard"
  | "alertas"
  | "centros-custo"
  | "metas"
  | "tributos"
  | "projecao"
  | "receitas"
  | "despesas"
  | "orcamentos"
  | "fluxo-caixa"
  | "conferencia"
  | "historico"
  | "importacao"
  | "cadastros";

function iniciaisEmpresa(nome: string) {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((palavra) => palavra.charAt(0))
    .join("")
    .toUpperCase();
}

function DashboardIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="2" />

      <rect x="14" y="3" width="7" height="7" rx="2" />

      <rect x="3" y="14" width="7" height="7" rx="2" />

      <rect x="14" y="14" width="7" height="7" rx="2" />
    </svg>
  );
}

function GoalsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.5" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function ProjectionIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m3 17 6-6 4 4 8-9" />
      <path d="M15 6h6v6" />
    </svg>
  );
}

function CashFlowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6c3 0 3 3 6 3s3-3 6-3 3 3 6 3M3 12c3 0 3 3 6 3s3-3 6-3 3 3 6 3M3 18c3 0 3 3 6 3s3-3 6-3 3 3 6 3" />
    </svg>
  );
}

function CostCenterIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2 4 2.5V9L12 11 8 9V4.5L12 2Zm-4 2.5 4 2.3 4-2.3M12 6.8V11M6 11l4 2.5V18l-4 2-4-2v-4.5L6 11Zm-4 2.5 4 2.3 4-2.3M6 15.8V20m12-9 4 2.5V18l-4 2-4-2v-4.5l4-2.5Zm-4 2.5 4 2.3 4-2.3M18 15.8V20" />
    </svg>
  );
}

function ExpenseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 3h14v18l-2-1-2 1-3-1-3 1-2-1-2 1V3Z" />
      <path d="M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H9M12 6v12" />
    </svg>
  );
}

function BudgetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 7H5a2 2 0 0 1 0-4h12v4M3 5v14a2 2 0 0 0 2 2h15V7" />
      <path d="M20 11h-5a2 2 0 0 0 0 4h5" />
      <path d="M16 13h.01" />
    </svg>
  );
}

function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12A9 9 0 1 0 6 5.3" />

      <path d="M3 4V10H9" />

      <path d="M12 7V12L15 14" />
    </svg>
  );
}

function ImportIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5" />
    </svg>
  );
}

function ClientsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="7" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3" />
      <path d="M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v3" />
    </svg>
  );
}

function ReconciliationIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3v18M8 21h8M4 7h16M5 7 2 15h6L5 7Zm14 0-3 8h6l-3-8Z" />
      <path d="M2 15a3 3 0 0 0 6 0m8 0a3 3 0 0 0 6 0" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 5H5V19H10" />

      <path d="M14 8L18 12L14 16" />

      <path d="M18 12H9" />
    </svg>
  );
}

function App() {
  const location = useLocation();

  const navigate = useNavigate();

  const [usuario, setUsuario] = useState<AuthUser | null>(null);

  const [verificandoSessao, setVerificandoSessao] = useState(true);
  const [mostrarBoasVindas, setMostrarBoasVindas] = useState(false);
  const focarPainel = useRef(false);
  const continuarBoasVindas = useCallback(() => {
    focarPainel.current = true;
    setMostrarBoasVindas(false);
  }, []);

  const [usuarioAtendido, setUsuarioAtendido] = useState<number>();
  const [visaoConsolidada, setVisaoConsolidada] = useState(false);
  const [clienteAtual, setClienteAtual] = useState<Cliente | null>(null);

  const [empresasMenu, setEmpresasMenu] = useState<Cliente[] | null>(null);
  const [trocandoEmpresa, setTrocandoEmpresa] = useState(false);
  const [erroEmpresa, setErroEmpresa] = useState("");
  const menuEmpresas = useRef<HTMLDetailsElement>(null);

  const [verificandoCliente, setVerificandoCliente] = useState(false);

  const [referenciaFinanceira, setReferenciaFinanceira] =
    useState<FinancialReference | null>(null);

  const paginaAtiva: PaginaAtiva =
    location.pathname === "/admin/cadastros" && usuario?.perfil === "ADMIN"
      ? "cadastros"
      : location.pathname === "/dashboard" || location.pathname === "/"
        ? "dashboard"
        : location.pathname === "/alertas"
          ? "alertas"
          : location.pathname === "/simulacao-tributaria"
            ? "tributos"
            : location.pathname === "/projecao"
              ? "projecao"
              : location.pathname === "/fluxo-caixa"
                ? "fluxo-caixa"
                : location.pathname === "/centros-custo"
                  ? "centros-custo"
                  : location.pathname === "/receitas"
                  ? "receitas"
                : location.pathname === "/despesas"
                    ? "despesas"
                    : location.pathname === "/orcamentos"
                      ? "orcamentos"
                      : location.pathname === "/conferencia-financeira"
                        ? "conferencia"
                        : location.pathname === "/historico"
                          ? "historico"
                          : location.pathname === "/importar"
                            ? "importacao"
                            : "metas";

  const [sidebarRecolhida, setSidebarRecolhida] = useState(false);

  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const { sidebarRef, mobile, drawerOpen } = useSidebarDrawer(
    menuMobileAberto && Boolean(usuario),
    setMenuMobileAberto,
  );

  useEffect(() => {
    let ativo = true;

    const verificarSessao = async () => {
      try {
        const usuarioAtual = await obterUsuarioAtual();

        if (ativo) {
          setVerificandoCliente(Boolean(usuarioAtual));
          setUsuario(usuarioAtual);
        }
      } catch (error) {
        console.error("Erro ao verificar sessão:", error);

        if (ativo) {
          setUsuario(null);
        }
      } finally {
        if (ativo) {
          setVerificandoSessao(false);
        }
      }
    };

    void verificarSessao();

    return () => {
      ativo = false;
    };
  }, []);

  useEffect(() => {
    let ativo = true;

    const controller = new AbortController();
    const verificarCliente = async () => {
      if (!usuario) {
        if (ativo) {
          setClienteAtual(null);
          setVerificandoCliente(false);
        }

        return;
      }

      try {
        const salvo = lerEscopoEmpresas(usuario.id);
        const usuarioId =
          usuario.perfil === "ADMIN" ? salvo?.usuarioAtendido : undefined;
        const cliente = await obterClienteAtual();
        const empresas = await listarEmpresasVinculadas(
          controller.signal,
          usuarioId,
        ).catch(() => []);
        if (!ativo) return;
        const pertenceAoGrupo = empresas.some(
          (empresa) => empresa.id === cliente?.id,
        );
        const contextoValido = usuarioId == null || pertenceAoGrupo;
        setClienteAtual(contextoValido ? cliente : null);
        setUsuarioAtendido(contextoValido ? usuarioId : undefined);
        setEmpresasMenu(contextoValido ? empresas : []);
        setVisaoConsolidada(
          salvo?.modo === "todas" && pertenceAoGrupo && empresas.length > 1,
        );
      } catch (error) {
        console.error("Erro ao verificar cliente atual:", error);

        if (ativo) {
          setClienteAtual(null);
        }
      } finally {
        if (ativo) {
          setVerificandoCliente(false);
        }
      }
    };

    void verificarCliente();

    return () => {
      ativo = false;
      controller.abort();
    };
  }, [usuario]);

  useEffect(() => {
    let ativo = true;

    const carregarReferenciaFinanceira = async () => {
      if (!usuario) {
        return;
      }

      /*
       * Para ADMIN, a referência só pode ser carregada
       * depois que houver um cliente selecionado.
       *
       * Para usuários comuns, o backend identifica
       * automaticamente o cliente da sessão.
       */
      if (usuario.perfil === "ADMIN" && !clienteAtual) {
        return;
      }

      try {
        const referencia = await obterReferenciaFinanceira();

        if (ativo) {
          setReferenciaFinanceira(referencia);
        }
      } catch (error) {
        console.error("Erro ao carregar referência financeira:", error);

        if (ativo) {
          setReferenciaFinanceira(null);
        }
      }
    };

    void carregarReferenciaFinanceira();

    return () => {
      ativo = false;
    };
  }, [usuario, clienteAtual]);

  const selecionarClienteAdmin = async (cliente: Cliente) => {
    const clienteSelecionado = await selecionarCliente(cliente.id);

    setReferenciaFinanceira(null);
    setClienteAtual(clienteSelecionado);
    setVisaoConsolidada(false);
  };

  useEffect(() => {
    if (!usuario || verificandoCliente) return;
    const controller = new AbortController();
    void listarEmpresasVinculadas(controller.signal, usuarioAtendido)
      .then((empresas) => {
        if (!controller.signal.aborted) setEmpresasMenu(empresas);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [usuario, location.pathname, usuarioAtendido, verificandoCliente]);

  async function trocarEmpresaMenu(empresa: Cliente) {
    if (!usuario || trocandoEmpresa) return;
    setTrocandoEmpresa(true);
    setErroEmpresa("");
    try {
      await selecionarClienteAdmin(empresa);
      salvarEscopoEmpresas(usuario.id, { modo: "individual", usuarioAtendido });
      if (menuEmpresas.current) menuEmpresas.current.open = false;
      setMenuMobileAberto(false);
    } catch {
      setErroEmpresa("Não foi possível trocar de empresa. Tente novamente.");
    } finally {
      setTrocandoEmpresa(false);
    }
  }

  const fecharMenuMobile = () => {
    setMenuMobileAberto(false);
  };

  const abrirMetas = () => {
    fecharMenuMobile();

    navigate("/metas");

    window.scrollTo({
      top: 0,

      behavior: "smooth",
    });
  };

  const abrirDashboard = () => {
    fecharMenuMobile();

    navigate("/dashboard");

    window.scrollTo({
      top: 0,

      behavior: "smooth",
    });
  };

  const abrirImportacao = () => {
    if (usuario?.perfil !== "ADMIN") {
      abrirMetas();

      return;
    }

    navigate("/importar");

    fecharMenuMobile();

    window.scrollTo({
      top: 0,

      behavior: "smooth",
    });
  };

  const realizarLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Erro ao encerrar sessão:", error);
    } finally {
      if (usuario) salvarEscopoEmpresas(usuario.id, null);
      setClienteAtual(null);

      setMostrarBoasVindas(false);
      setUsuario(null);

      navigate("/metas");

      fecharMenuMobile();
    }
  };

  const [premiumMenu, setPremiumMenu] = useState<string | null>(null);
  const acessoPlano = useCompanyPlan(
    usuario?.id,
    usuario?.perfil === "ADMIN",
    clienteAtual?.id,
    visaoConsolidada && (empresasMenu?.length ?? 0) > 1,
    Boolean(usuario) && !verificandoCliente,
  );
  const paginaPremium = [
    "orcamentos",
    "projecao",
    "tributos",
    "alertas",
    "conferencia",
  ].includes(paginaAtiva);

  if (verificandoSessao) {
    return <LoadingScreen key="sessao" />;
  }

  if (!usuario) {
    return (
      <Login
        onLogin={(usuarioAutenticado) => {
          setVerificandoCliente(true);
          setMostrarBoasVindas(true);
          setEmpresasMenu(null);
          setErroEmpresa("");
          setUsuarioAtendido(undefined);
          setVisaoConsolidada(false);
          setUsuario(usuarioAutenticado);

          navigate("/dashboard");
        }}
      />
    );
  }
  if (verificandoCliente) {
    return (
      <LoadingScreen
        key="cliente"
        messages={[
          "Preparando seu acesso…",
          "Carregando a empresa selecionada…",
          "A consulta está demorando um pouco mais. Aguarde…",
        ]}
      />
    );
  }

  if (
    usuario.perfil === "ADMIN" &&
    !clienteAtual &&
    paginaAtiva !== "cadastros"
  ) {
    return (
      <ClientSelector
        onSelecionar={async (empresa, usuarioId) => {
          const vinculadas =
            usuarioId == null
              ? []
              : await listarEmpresasVinculadas(
                  new AbortController().signal,
                  usuarioId,
                );
          if (
            usuarioId != null &&
            !vinculadas.some((vinculo) => vinculo.id === empresa.id)
          ) {
            throw new Error(
              "Os vínculos mudaram. Recarregue a lista de clientes.",
            );
          }
          await selecionarClienteAdmin(empresa);
          setUsuarioAtendido(usuarioId);
          setEmpresasMenu(vinculadas);
          const modo = vinculadas.length > 1 ? "todas" : "individual";
          setVisaoConsolidada(modo === "todas");
          salvarEscopoEmpresas(usuario.id, {
            modo,
            usuarioAtendido: usuarioId,
          });
          navigate("/dashboard");
        }}
      />
    );
  }
  if (mostrarBoasVindas) {
    return (
      <WelcomeScreen nome={usuario.nome} onContinue={continuarBoasVindas} />
    );
  }
  const usuarioAdmin = usuario.perfil === "ADMIN";
  const consolidadoAtivo = visaoConsolidada && (empresasMenu?.length ?? 0) > 1;
  const paginaAceitaConsolidacao =
    paginaAtiva === "dashboard" ||
    paginaAtiva === "despesas" ||
    paginaAtiva === "receitas" ||
    paginaAtiva === "fluxo-caixa" ||
    paginaAtiva === "centros-custo" ||
    paginaAtiva === "historico" ||
    paginaAtiva === "orcamentos" ||
    paginaAtiva === "projecao" ||
    paginaAtiva === "conferencia";
  const exigeEmpresaIndividual =
    consolidadoAtivo &&
    !paginaAceitaConsolidacao &&
    paginaAtiva !== "cadastros";
  const empresaDoSeletor = empresasMenu?.find(
    (empresa) => empresa.id === clienteAtual?.id,
  );

  return (
    <PlanAccessContext.Provider value={acessoPlano}>
      <div
        className={`finvista-app finvista-shell-v2 ${
          sidebarRecolhida ? "finvista-app-sidebar-collapsed" : ""
        }`}
      >
        <aside
          id="finvista-sidebar"
          ref={sidebarRef}
          role={drawerOpen ? "dialog" : undefined}
          aria-modal={drawerOpen ? true : undefined}
          aria-label={drawerOpen ? "Menu principal" : "Menu lateral"}
          inert={mobile && !drawerOpen}
          className={`finvista-sidebar ${
            menuMobileAberto ? "finvista-sidebar-mobile-open" : ""
          }`}
        >
          <div className="finvista-sidebar-inner">
            <button
              type="button"
              className="finvista-sidebar-toggle"
              onClick={() => setSidebarRecolhida((valorAtual) => !valorAtual)}
              aria-label={
                sidebarRecolhida
                  ? "Expandir menu lateral"
                  : "Recolher menu lateral"
              }
              title={sidebarRecolhida ? "Expandir menu" : "Recolher menu"}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d={sidebarRecolhida ? "M9 6L15 12L9 18" : "M15 6L9 12L15 18"}
                />
              </svg>
            </button>

            <button
              type="button"
              className="finvista-drawer-close"
              aria-label="Fechar menu lateral"
              onClick={fecharMenuMobile}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <div className="finvista-brand">
              <img
                className="finvista-brand-image"
                src={logoEscuro}
                alt="FinVista — Financial Intelligence"
              />
              <img
                className="finvista-brand-icon"
                src={marcaIcone}
                alt="FinVista"
              />
            </div>

            {(!sidebarRecolhida || mobile) &&
              empresasMenu &&
              empresasMenu.length > 1 && (
                <details
                  ref={menuEmpresas}
                  className="finvista-company-selector"
                  onKeyDown={(event) => {
                    if (event.key === "Escape" && event.currentTarget.open) {
                      event.stopPropagation();
                      event.currentTarget.open = false;
                      event.currentTarget.querySelector("summary")?.focus();
                    }
                  }}
                >
                  <summary>
                    <span
                      className="finvista-company-avatar"
                      aria-hidden="true"
                    >
                      {consolidadoAtivo
                        ? "F"
                        : iniciaisEmpresa(empresaDoSeletor?.nome ?? "") || "F"}
                    </span>
                    <span className="finvista-company-caption">
                      <strong>
                        {consolidadoAtivo
                          ? `${empresasMenu.length} empresas`
                          : (empresaDoSeletor?.nome ?? "Selecionar empresa")}
                      </strong>
                      <small>
                        {consolidadoAtivo
                          ? "Visão consolidada do grupo"
                          : "Empresa ativa"}
                      </small>
                    </span>
                    <span
                      className="finvista-company-chevron"
                      aria-hidden="true"
                    >
                      ⌄
                    </span>
                  </summary>
                  <div className="finvista-company-options">
                    <small>Empresas</small>
                    {trocandoEmpresa && <p role="status">Trocando empresa…</p>}
                    {erroEmpresa && <p role="alert">{erroEmpresa}</p>}
                    <button
                      type="button"
                      className="finvista-company-all"
                      disabled={trocandoEmpresa}
                      aria-current={consolidadoAtivo ? "true" : undefined}
                      onClick={() => {
                        setVisaoConsolidada(true);
                        salvarEscopoEmpresas(usuario.id, {
                          modo: "todas",
                          usuarioAtendido,
                        });
                        if (menuEmpresas.current)
                          menuEmpresas.current.open = false;
                        setMenuMobileAberto(false);
                      }}
                    >
                      <span aria-hidden="true">▦</span>
                      <span>Todas as empresas</span>
                      {consolidadoAtivo && <span aria-hidden="true">✓</span>}
                    </button>
                    {empresasMenu.map((empresa) => {
                      const ativa =
                        !consolidadoAtivo && empresa.id === clienteAtual?.id;
                      return (
                        <button
                          type="button"
                          key={empresa.id}
                          disabled={trocandoEmpresa}
                          aria-current={ativa ? "true" : undefined}
                          onClick={() => void trocarEmpresaMenu(empresa)}
                        >
                          <span aria-hidden="true">
                            {iniciaisEmpresa(empresa.nome)}
                          </span>
                          <span>{empresa.nome}</span>
                          {ativa && <span aria-hidden="true">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}

            <div className="finvista-sidebar-divider" />

            <nav
              className="finvista-navigation"
              aria-label="Navegação principal"
              onClickCapture={(event) => {
                if (
                  event.target instanceof Element &&
                  event.target.closest("a[href]")
                )
                  setPremiumMenu(null);
              }}
            >
              <span className="finvista-navigation-label">ANÁLISE</span>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "dashboard" ? "finvista-nav-item-active" : ""
                }`}
                href="/dashboard"
                aria-label="Painel executivo"
                title="Painel executivo"
                aria-current={paginaAtiva === "dashboard" ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();

                  abrirDashboard();
                }}
              >
                <span className="finvista-nav-icon">
                  <DashboardIcon />
                </span>

                <span>Painel executivo</span>
              </a>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "fluxo-caixa"
                    ? "finvista-nav-item-active"
                    : ""
                }`}
                href="/fluxo-caixa"
                aria-label="Fluxo de caixa"
                title="Fluxo de caixa"
                aria-current={
                  paginaAtiva === "fluxo-caixa" ? "page" : undefined
                }
                onClick={(event) => {
                  event.preventDefault();

                  fecharMenuMobile();

                  navigate("/fluxo-caixa");

                  window.scrollTo({
                    top: 0,

                    behavior: "smooth",
                  });
                }}
              >
                <span className="finvista-nav-icon">
                  <CashFlowIcon />
                </span>

                <span>Fluxo de caixa</span>
              </a>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "receitas" ? "finvista-nav-item-active" : ""
                }`}
                href="/receitas"
                aria-label="Receitas"
                title="Receitas"
                aria-current={paginaAtiva === "receitas" ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();

                  fecharMenuMobile();

                  navigate("/receitas");

                  window.scrollTo({
                    top: 0,

                    behavior: "smooth",
                  });
                }}
              >
                <span className="finvista-nav-icon">
                  <ExpenseIcon />
                </span>

                <span>Receitas</span>
              </a>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "despesas" ? "finvista-nav-item-active" : ""
                }`}
                href="/despesas"
                aria-label="Despesas"
                title="Despesas"
                aria-current={paginaAtiva === "despesas" ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();

                  fecharMenuMobile();

                  navigate("/despesas");

                  window.scrollTo({
                    top: 0,

                    behavior: "smooth",
                  });
                }}
              >
                <span className="finvista-nav-icon">
                  <ExpenseIcon />
                </span>

                <span>Despesas</span>
              </a>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "centros-custo"
                    ? "finvista-nav-item-active"
                    : ""
                }`}
                href="/centros-custo"
                aria-label="Centros de custo"
                title="Centros de custo"
                aria-current={
                  paginaAtiva === "centros-custo" ? "page" : undefined
                }
                onClick={(event) => {
                  event.preventDefault();

                  fecharMenuMobile();

                  navigate("/centros-custo");

                  window.scrollTo({
                    top: 0,

                    behavior: "smooth",
                  });
                }}
              >
                <span className="finvista-nav-icon">
                  <CostCenterIcon />
                </span>

                <span>Centros de custo</span>
              </a>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "historico" ? "finvista-nav-item-active" : ""
                }`}
                href="/historico"
                aria-label="Histórico"
                title="Histórico"
                aria-current={paginaAtiva === "historico" ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();

                  fecharMenuMobile();

                  navigate("/historico");

                  window.scrollTo({
                    top: 0,

                    behavior: "smooth",
                  });
                }}
              >
                <span className="finvista-nav-icon">
                  <HistoryIcon />
                </span>

                <span>Histórico</span>
              </a>

              <span className="finvista-navigation-label finvista-navigation-group">
                PLANEJAMENTO
              </span>

              <a
                className={`finvista-nav-item ${
                  paginaAtiva === "metas" ? "finvista-nav-item-active" : ""
                }`}
                href="/metas"
                aria-label="Metas"
                title="Metas"
                aria-current={paginaAtiva === "metas" ? "page" : undefined}
                onClick={(event) => {
                  event.preventDefault();

                  abrirMetas();
                }}
              >
                <span className="finvista-nav-icon">
                  <GoalsIcon />
                </span>

                <span>Metas</span>
              </a>

              <div className="fv-premium-nav-row">
                <a
                  className={`finvista-nav-item ${
                    paginaAtiva === "orcamentos"
                      ? "finvista-nav-item-active"
                      : ""
                  }`}
                  href="/orcamentos"
                  aria-label={
                    !acessoPlano.loading &&
                    !acessoPlano.error &&
                    !acessoPlano.premium
                      ? "Orçamentos · Premium"
                      : "Orçamentos"
                  }
                  title="Orçamentos"
                  aria-current={
                    paginaAtiva === "orcamentos" ? "page" : undefined
                  }
                  onClick={(event) => {
                    event.preventDefault();

                    fecharMenuMobile();

                    navigate("/orcamentos");

                    window.scrollTo({
                      top: 0,

                      behavior: "smooth",
                    });
                  }}
                >
                  <span className="finvista-nav-icon">
                    <BudgetIcon />
                  </span>

                  <span className="fv-premium-nav-name">Orçamentos</span>
                </a>
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <button
                      type="button"
                      className="fv-premium-menu-trigger"
                      aria-label="Conhecer Premium: Orçamentos"
                      aria-expanded={premiumMenu === "/orcamentos"}
                      aria-controls={
                        premiumMenu === "/orcamentos"
                          ? "premium-menu-orcamentos"
                          : undefined
                      }
                      onClick={() => {
                        setSidebarRecolhida(false);
                        setPremiumMenu((current) =>
                          current === "/orcamentos" ? null : "/orcamentos",
                        );
                      }}
                    >
                      <PremiumLock />
                    </button>
                  )}
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error &&
                  premiumMenu === "/orcamentos" && (
                    <PremiumMenuInfo
                      id="premium-menu-orcamentos"
                      onClose={() => setPremiumMenu(null)}
                    />
                  )}
              </div>

              <div className="fv-premium-nav-row">
                <a
                  className={`finvista-nav-item ${
                    paginaAtiva === "projecao" ? "finvista-nav-item-active" : ""
                  }`}
                  href="/projecao"
                  aria-label={
                    !acessoPlano.loading &&
                    !acessoPlano.error &&
                    !acessoPlano.premium
                      ? "Projeção · Premium"
                      : "Projeção"
                  }
                  title="Projeção"
                  aria-current={paginaAtiva === "projecao" ? "page" : undefined}
                  onClick={(event) => {
                    event.preventDefault();

                    fecharMenuMobile();

                    navigate("/projecao");

                    window.scrollTo({
                      top: 0,

                      behavior: "smooth",
                    });
                  }}
                >
                  <span className="finvista-nav-icon">
                    <ProjectionIcon />
                  </span>

                  <span className="fv-premium-nav-name">Projeção</span>
                </a>
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <button
                      type="button"
                      className="fv-premium-menu-trigger"
                      aria-label="Conhecer Premium: Projeção"
                      aria-expanded={premiumMenu === "/projecao"}
                      aria-controls={
                        premiumMenu === "/projecao"
                          ? "premium-menu-projecao"
                          : undefined
                      }
                      onClick={() => {
                        setSidebarRecolhida(false);
                        setPremiumMenu((current) =>
                          current === "/projecao" ? null : "/projecao",
                        );
                      }}
                    >
                      <PremiumLock />
                    </button>
                  )}
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error &&
                  premiumMenu === "/projecao" && (
                    <PremiumMenuInfo
                      id="premium-menu-projecao"
                      onClose={() => setPremiumMenu(null)}
                    />
                  )}
              </div>

              <div className="fv-premium-nav-row">
                <a
                  className={`finvista-nav-item ${
                    paginaAtiva === "tributos" ? "finvista-nav-item-active" : ""
                  }`}
                  href="/simulacao-tributaria"
                  aria-label={
                    !acessoPlano.loading &&
                    !acessoPlano.error &&
                    !acessoPlano.premium
                      ? "Simulação tributária · Premium"
                      : "Simulação tributária"
                  }
                  title="Simulação tributária"
                  aria-current={paginaAtiva === "tributos" ? "page" : undefined}
                  onClick={(event) => {
                    event.preventDefault();

                    fecharMenuMobile();

                    navigate("/simulacao-tributaria");

                    window.scrollTo({
                      top: 0,

                      behavior: "smooth",
                    });
                  }}
                >
                  <span className="finvista-nav-icon">
                    <ProjectionIcon />
                  </span>

                  <span className="fv-premium-nav-name">
                    Simulação tributária
                  </span>
                </a>
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <button
                      type="button"
                      className="fv-premium-menu-trigger"
                      aria-label="Conhecer Premium: Simulação tributária"
                      aria-expanded={premiumMenu === "/simulacao-tributaria"}
                      aria-controls={
                        premiumMenu === "/simulacao-tributaria"
                          ? "premium-menu-tributos"
                          : undefined
                      }
                      onClick={() => {
                        setSidebarRecolhida(false);
                        setPremiumMenu((current) =>
                          current === "/simulacao-tributaria"
                            ? null
                            : "/simulacao-tributaria",
                        );
                      }}
                    >
                      <PremiumLock />
                    </button>
                  )}
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error &&
                  premiumMenu === "/simulacao-tributaria" && (
                    <PremiumMenuInfo
                      id="premium-menu-tributos"
                      onClose={() => setPremiumMenu(null)}
                    />
                  )}
              </div>

              <span className="finvista-navigation-label finvista-navigation-group">
                CONTROLE
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <small className="fv-premium-label">PREMIUM</small>
                  )}
              </span>

              <div className="fv-premium-nav-row">
                <a
                  className={`finvista-nav-item ${paginaAtiva === "alertas" ? "finvista-nav-item-active" : ""}`}
                  href="/alertas"
                  aria-label={
                    !acessoPlano.loading &&
                    !acessoPlano.error &&
                    !acessoPlano.premium
                      ? "Central de alertas · Premium"
                      : "Central de alertas"
                  }
                  title="Central de alertas"
                  aria-current={paginaAtiva === "alertas" ? "page" : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    setMenuMobileAberto(false);
                    navigate("/alertas");
                  }}
                >
                  <span className="finvista-nav-icon">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 3a6 6 0 0 0-6 6v5l-2 3h16l-2-3V9a6 6 0 0 0-6-6Z" />
                      <path d="M9 20h6" />
                    </svg>
                  </span>
                  <span className="fv-premium-nav-name">
                    Central de alertas
                  </span>
                </a>
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <button
                      type="button"
                      className="fv-premium-menu-trigger"
                      aria-label="Conhecer Premium: Central de alertas"
                      aria-expanded={premiumMenu === "/alertas"}
                      aria-controls={
                        premiumMenu === "/alertas"
                          ? "premium-menu-alertas"
                          : undefined
                      }
                      onClick={() => {
                        setSidebarRecolhida(false);
                        setPremiumMenu((current) =>
                          current === "/alertas" ? null : "/alertas",
                        );
                      }}
                    >
                      <PremiumLock />
                    </button>
                  )}
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error &&
                  premiumMenu === "/alertas" && (
                    <PremiumMenuInfo
                      id="premium-menu-alertas"
                      onClose={() => setPremiumMenu(null)}
                    />
                  )}
              </div>

              <div className="fv-premium-nav-row">
                <a
                  className={`finvista-nav-item ${paginaAtiva === "conferencia" ? "finvista-nav-item-active" : ""}`}
                  href="/conferencia-financeira"
                  aria-label={
                    !acessoPlano.loading &&
                    !acessoPlano.error &&
                    !acessoPlano.premium
                      ? "Conferência financeira · Premium"
                      : "Conferência financeira"
                  }
                  title="Conferência financeira"
                  aria-current={
                    paginaAtiva === "conferencia" ? "page" : undefined
                  }
                  onClick={(event) => {
                    event.preventDefault();
                    fecharMenuMobile();
                    navigate("/conferencia-financeira");
                    window.scrollTo({ top: 0 });
                  }}
                >
                  <span className="finvista-nav-icon">
                    <ReconciliationIcon />
                  </span>
                  <span className="fv-premium-nav-name">
                    Conferência financeira
                  </span>
                </a>
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error && (
                    <button
                      type="button"
                      className="fv-premium-menu-trigger"
                      aria-label="Conhecer Premium: Conferência financeira"
                      aria-expanded={premiumMenu === "/conferencia-financeira"}
                      aria-controls={
                        premiumMenu === "/conferencia-financeira"
                          ? "premium-menu-conferencia-financeira"
                          : undefined
                      }
                      onClick={() => {
                        setSidebarRecolhida(false);
                        setPremiumMenu((current) =>
                          current === "/conferencia-financeira"
                            ? null
                            : "/conferencia-financeira",
                        );
                      }}
                    >
                      <PremiumLock />
                    </button>
                  )}
                {!acessoPlano.premium &&
                  !acessoPlano.loading &&
                  !acessoPlano.error &&
                  premiumMenu === "/conferencia-financeira" && (
                    <PremiumMenuInfo
                      id="premium-menu-conferencia-financeira"
                      onClose={() => setPremiumMenu(null)}
                    />
                  )}
              </div>

              {usuarioAdmin && (
                <>
                  <span className="finvista-navigation-label finvista-navigation-group">
                    GESTÃO
                  </span>

                  <a
                    className={`finvista-nav-item ${
                      paginaAtiva === "importacao"
                        ? "finvista-nav-item-active"
                        : ""
                    }`}
                    href="/importar"
                    aria-label="Importar dados"
                    title="Importar dados"
                    aria-current={
                      paginaAtiva === "importacao" ? "page" : undefined
                    }
                    onClick={(event) => {
                      event.preventDefault();

                      abrirImportacao();
                    }}
                  >
                    <span className="finvista-nav-icon">
                      <ImportIcon />
                    </span>

                    <span>Importar dados</span>
                  </a>

                  <a
                    className={`finvista-nav-item ${paginaAtiva === "cadastros" ? "finvista-nav-item-active" : ""}`}
                    href="/admin/cadastros"
                    aria-label="Clientes e usuários"
                    title="Clientes e usuários"
                    aria-current={
                      paginaAtiva === "cadastros" ? "page" : undefined
                    }
                    onClick={(event) => {
                      event.preventDefault();
                      fecharMenuMobile();
                      navigate("/admin/cadastros");
                      window.scrollTo({ top: 0 });
                    }}
                  >
                    <span className="finvista-nav-icon">
                      <ClientsIcon />
                    </span>
                    <span>Clientes e usuários</span>
                  </a>
                </>
              )}
            </nav>

            <div className="finvista-sidebar-bottom">
              <div
                className="finvista-sidebar-user"
                role="group"
                aria-label={`Usuário: ${usuario.nome}`}
                title={usuario.nome}
              >
                <span className="finvista-user-avatar" aria-hidden="true">
                  {usuario.nome.trim().charAt(0).toUpperCase()}
                </span>
                <div className="finvista-user-info">
                  <strong title={usuario.nome}>{usuario.nome}</strong>
                  <span>{usuarioAdmin ? "Administrador" : "Cliente"}</span>
                </div>
              </div>
              <button
                type="button"
                className="finvista-sidebar-logout"
                onClick={() => {
                  void realizarLogout();
                }}
                title="Sair do FinVista"
                aria-label="Sair do FinVista"
              >
                <LogoutIcon />
                <span>Sair</span>
              </button>
            </div>
          </div>
        </aside>

        {drawerOpen && (
          <button
            type="button"
            className="finvista-mobile-overlay"
            onClick={fecharMenuMobile}
            aria-label="Fechar menu"
          />
        )}

        <div className="finvista-workspace" inert={drawerOpen}>
          <header className="finvista-topbar">
            <div className="finvista-topbar-left">
              <button
                type="button"
                className="finvista-mobile-menu-button"
                onClick={() => setMenuMobileAberto((valorAtual) => !valorAtual)}
                aria-label={menuMobileAberto ? "Fechar menu" : "Abrir menu"}
                aria-expanded={drawerOpen}
                aria-controls="finvista-sidebar"
              >
                <span />

                <span />

                <span />
              </button>

              <nav
                className="finvista-breadcrumb"
                aria-label="Caminho da página"
              >
                <span>FinVista</span>
                <span aria-hidden="true">›</span>
                <span aria-current="page">
                  {paginaAtiva === "cadastros"
                    ? "Clientes e usuários"
                    : paginaAtiva === "dashboard"
                      ? "Painel executivo"
                      : paginaAtiva === "alertas"
                        ? "Central de Alertas"
                        : paginaAtiva === "metas"
                          ? "Metas financeiras"
                          : paginaAtiva === "tributos"
                            ? "Simulação tributária"
                            : paginaAtiva === "projecao"
                              ? "Projeção financeira"
                              : paginaAtiva === "fluxo-caixa"
                                ? "Fluxo de caixa"
                                : paginaAtiva === "centros-custo"
                                  ? "Centros de custo"
                                  : paginaAtiva === "receitas"
                                ? "Receitas"
                              : paginaAtiva === "despesas"
                                    ? "Despesas"
                                    : paginaAtiva === "orcamentos"
                                      ? "Orçamentos"
                                      : paginaAtiva === "historico"
                                        ? "Histórico"
                                        : "Importação de dados"}
                </span>
              </nav>
            </div>

            <div className="finvista-topbar-actions">
              <VisualThemeToggle />
              <span
                className="finvista-data-badge"
                title="Base de dados do FinVista"
              >
                <i aria-hidden="true" />
                Dados do FinVista
              </span>
              <span
                className="finvista-reference-badge"
                hidden={[
                  "dashboard",
                  "metas",
                  "projecao",
                  "tributos",
                  "fluxo-caixa",
                  "centros-custo",
                  "despesas",
                "receitas",
                  "orcamentos",
                  "historico",
                  "conferencia",
                ].includes(paginaAtiva)}
                title="Referência financeira da empresa; os filtros permanecem em cada página"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M7 3v4M17 3v4M3 10h18" />
                </svg>
                <span className="finvista-reference-label">Referência:</span>{" "}
                {referenciaFinanceira?.mesAno ?? "Não disponível"}
              </span>
            </div>
          </header>

          <AnalysisPeriodProvider
            key={`${usuario.id}:${clienteAtual?.id ?? "cliente-sessao"}`}
          >
            <main
              className="finvista-main"
              inert={trocandoEmpresa}
              tabIndex={-1}
              ref={(element) => {
                if (element && focarPainel.current) {
                  element.focus();
                  focarPainel.current = false;
                }
              }}
            >
              <FinancialCriteriaWorkspace
                key={clienteAtual?.id}
                page={exigeEmpresaIndividual ? "" : paginaAtiva}
                clienteId={clienteAtual?.id}
                consolidado={consolidadoAtivo && paginaAceitaConsolidacao}
                usuarioAtendido={usuarioAtendido}
              >
                <PageBoundary
                  key={`${paginaAtiva}:${consolidadoAtivo ? "todas" : "individual"}`}
                >
                  {paginaPremium &&
                  (acessoPlano.loading ||
                    acessoPlano.error ||
                    !acessoPlano.premium) ? (
                    <PremiumGate onBack={() => navigate("/dashboard")} />
                  ) : exigeEmpresaIndividual ? (
                    <section
                      className="executive-panel"
                      aria-labelledby="empresa-individual-title"
                    >
                      <h2 id="empresa-individual-title">
                        Selecione uma empresa
                      </h2>
                      <p>Esta página está disponível na visão individual.</p>
                      {erroEmpresa && <p role="alert">{erroEmpresa}</p>}
                      {empresasMenu?.map((empresa) => (
                        <p key={empresa.id}>
                          <button
                            type="button"
                            disabled={trocandoEmpresa}
                            onClick={() => void trocarEmpresaMenu(empresa)}
                          >
                            {empresa.nome}
                          </button>
                        </p>
                      ))}
                    </section>
                  ) : paginaAtiva === "cadastros" && usuarioAdmin ? (
                    <AdminRegistration
                      usuarioAtualId={usuario.id}
                      onVoltar={() => navigate("/metas")}
                      textoVoltar="Voltar às metas"
                    />
                  ) : paginaAtiva === "dashboard" ? (
                    <Dashboard
                      key={consolidadoAtivo ? "consolidado" : clienteAtual?.id}
                    />
                  ) : paginaAtiva === "alertas" ? (
                    <AlertCenter />
                  ) : paginaAtiva === "metas" ? (
                    <SpendingGoals />
                  ) : paginaAtiva === "tributos" ? (
                    <TaxSimulation
                      key={clienteAtual?.id}
                      empresaNome={clienteAtual?.nome}
                    />
                  ) : paginaAtiva === "projecao" ? (
                    <Projection />
                  ) : paginaAtiva === "fluxo-caixa" ? (
                    <CashFlow />
                  ) : paginaAtiva === "centros-custo" ? (
                    <CostCenters />
                  ) : paginaAtiva === "receitas" ? (
                  <Revenues key={`${consolidadoAtivo ? "todas" : clienteAtual?.id}:${usuarioAtendido ?? ""}`} />
                ) : paginaAtiva === "despesas" ? (
                    <Expenses
                      key={consolidadoAtivo ? "consolidado" : clienteAtual?.id}
                    />
                  ) : paginaAtiva === "orcamentos" ? (
                    consolidadoAtivo ? (
                      <GroupBudgets
                        onEmpresa={trocarEmpresaMenu}
                        empresas={empresasMenu ?? []}
                      />
                    ) : (
                      <Budgets />
                    )
                  ) : paginaAtiva === "conferencia" && consolidadoAtivo ? (
                    <GroupConference
                      usuarioAtendido={usuarioAtendido}
                      clienteId={clienteAtual?.id}
                      empresas={empresasMenu ?? []}
                      onEmpresa={trocarEmpresaMenu}
                    />
                  ) : paginaAtiva === "conferencia" ? (
                    <FinancialControlCenter
                      key={clienteAtual?.id ?? "sem-cliente"}
                      clienteId={clienteAtual?.id}
                      admin={usuarioAdmin}
                    />
                  ) : paginaAtiva === "historico" ? (
                    <History key={clienteAtual?.id ?? "sem-cliente"} />
                  ) : usuarioAdmin ? (
                    <ImportData
                      key={clienteAtual?.id ?? "sem-cliente"}
                      cliente={clienteAtual}
                    />
                  ) : (
                    <SpendingGoals />
                  )}
                </PageBoundary>
              </FinancialCriteriaWorkspace>
            </main>
          </AnalysisPeriodProvider>

          <footer className="finvista-footer">
            <div className="finvista-footer-brand">
              <img
                className="finvista-brand-image"
                src={logoEscuro}
                alt="FinVista — Financial Intelligence"
              />
            </div>

            <div className="finvista-footer-info">
              <div className="finvista-footer-item">
                <small>DADOS</small>

                <span>
                  <i className="finvista-footer-status-dot" />
                  Ambiente local
                </span>
              </div>

              <div className="finvista-footer-separator" />

              <div className="finvista-footer-item">
                <small>{usuarioAdmin ? "VERSÃO" : "PLANO · VERSÃO"}</small>

                <span>
                  {usuarioAdmin || acessoPlano.loading || acessoPlano.error
                    ? "v2.4"
                    : `${acessoPlano.premium ? "Plano Premium" : "Plano Essencial"} · v2.4`}
                </span>
              </div>

              <div className="finvista-footer-separator" />

              <span className="finvista-footer-copyright">© 2026 FinVista</span>
            </div>
          </footer>
        </div>
      </div>
    </PlanAccessContext.Provider>
  );
}

export default App;
