import { useEffect, useRef } from "react";
import { usePlanAccess } from "../contexts/planAccessContext";

export function PremiumLock() {
  return (
    <span className="fv-premium-lock" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="10" width="14" height="11" rx="2.5" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        <circle cx="12" cy="15" r="1" />
        <path d="M12 16v2" />
      </svg>
    </span>
  );
}

export function PremiumGate({ onBack }: { onBack: () => void }) {
  const plan = usePlanAccess();
  if (plan.loading)
    return (
      <p role="status" className="fv-plan-message">
        Verificando acesso…
      </p>
    );
  if (plan.error)
    return (
      <section className="fv-plan-message" role="alert">
        <p>{plan.error}</p>
        <button type="button" onClick={plan.refresh}>
          Tentar novamente
        </button>
      </section>
    );
  return (
    <section className="fv-plan-message">
      <PremiumLock />
      <h1>Acesso restrito ao Premium</h1>
      <p>
        Análise e Metas continuam disponíveis no seu plano. Consulte os detalhes
        pelo cadeado no menu.
      </p>
      <button type="button" onClick={onBack}>
        Voltar ao painel
      </button>
    </section>
  );
}
export function PremiumMenuInfo({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  return (
    <section
      ref={panel}
      id={id}
      className="fv-premium-menu-info"
      tabIndex={-1}
      aria-labelledby={`${id}-title`}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="fv-premium-menu-heading">
        <strong id={`${id}-title`}>Conhecer Premium</strong>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar informações do Premium"
        >
          ×
        </button>
      </div>
      <p>
        Libere Orçamentos, Projeção, Central de alertas e Conferência
        financeira.
      </p>
      <p>Análise e Metas já estão incluídas no seu plano.</p>
      <p>
        Para solicitar a liberação, fale com o responsável pelo seu atendimento.
      </p>
    </section>
  );
}
