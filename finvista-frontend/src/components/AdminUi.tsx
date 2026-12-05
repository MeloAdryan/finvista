import { useEffect, useId, useRef, type ReactNode } from "react";
export function AdminIcon({
  name,
}: {
  name:
    | "plus"
    | "search"
    | "refresh"
    | "edit"
    | "dots"
    | "close"
    | "back"
    | "next"
    | "ban"
    | "trash";
}) {
  const paths = {
    plus: <path d="M12 5v14M5 12h14" />,
    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 5 5" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 5v5h-5M20 10a8 8 0 1 0-1 7" />
      </>
    ),
    edit: (
      <>
        <path d="m15 4 5 5-11 11H4v-5Z" />
        <path d="m12 7 5 5" />
      </>
    ),
    dots: (
      <>
        <circle cx="12" cy="5" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="12" cy="19" r="1" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    back: <path d="m14 6-6 6 6 6" />,
    next: <path d="m10 6 6 6-6 6" />,
    ban: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m6 6 12 12" />
      </>
    ),
    trash: (
      <>
        <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
export function AdminDialog({
  title,
  subtitle,
  drawer = false,
  alert = false,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  drawer?: boolean;
  alert?: boolean;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    titleId = useId();
  useEffect(() => {
    const el = ref.current;
    const active = document.activeElement;
    const previous =
      active instanceof Element
        ? (active.closest("details")?.querySelector("summary") ?? active)
        : active;
    el?.showModal();
    return () => {
      el?.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`ad-dialog ${drawer ? "ad-drawer" : ""}`}
      role={alert ? "alertdialog" : "dialog"}
      aria-labelledby={titleId}
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header>
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          type="button"
          className="ad-icon-button"
          disabled={busy}
          aria-label="Fechar janela"
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function AdminRowMenu({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !ref.current?.contains(e.target) &&
        ref.current
      )
        ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  return (
    <details
      name="ad-row-actions"
      className="ad-row-menu"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current) {
          ref.current.open = false;
          ref.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary
        aria-label={label}
        aria-disabled={disabled}
        onClick={(e) => {
          if (disabled) e.preventDefault();
        }}
      >
        <AdminIcon name="dots" />
      </summary>
      <div
        className="ad-menu-content"
        onClick={(e) => {
          if (
            e.target instanceof Element &&
            e.target.closest("button") &&
            ref.current
          )
            ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
export function AdminOrder({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="ad-order">
      Ordenar por
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="AZ">Nome · A–Z</option>
        <option value="ZA">Nome · Z–A</option>
        <option value="RECENTES">Modificação · mais recentes</option>
        <option value="ANTIGOS">Modificação · mais antigas</option>
      </select>
    </label>
  );
}
export function AdminPagination({
  current,
  pages,
  start,
  end,
  total,
  kind,
  disabled,
  onChange,
}: {
  current: number;
  pages: number;
  start: number;
  end: number;
  total: number;
  kind: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <footer className="ad-pagination">
      <p>
        Mostrando {start}–{end} de {total} {kind}
      </p>
      <div>
        <button
          type="button"
          className="ad-icon-button"
          aria-label="Página anterior"
          disabled={disabled || current === 0}
          onClick={() => onChange(current - 1)}
        >
          <AdminIcon name="back" />
        </button>
        <span>
          Página {current + 1} de {pages}
        </span>
        <button
          type="button"
          className="ad-icon-button"
          aria-label="Próxima página"
          disabled={disabled || current + 1 >= pages}
          onClick={() => onChange(current + 1)}
        >
          <AdminIcon name="next" />
        </button>
      </div>
    </footer>
  );
}
export function AdminStatus({
  active,
  feminine = false,
}: {
  active: boolean;
  feminine?: boolean;
}) {
  return (
    <span className={`ad-pill ${active ? "ad-active" : "ad-inactive"}`}>
      {active ? "●" : "○"}{" "}
      {active
        ? feminine
          ? "Ativa"
          : "Ativo"
        : feminine
          ? "Inativa"
          : "Inativo"}
    </span>
  );
}
export function AdminPlan({ plan }: { plan?: string }) {
  return (
    <span
      className={`ad-pill ${plan === "ESSENCIAL" ? "ad-essential" : "ad-premium"}`}
    >
      {plan === "ESSENCIAL" ? "Essencial" : "Premium"}
    </span>
  );
}
