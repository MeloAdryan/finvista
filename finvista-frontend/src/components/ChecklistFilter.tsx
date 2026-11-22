import { useEffect, useId, useRef, useState } from "react";
import "../styles/checklist-filter.css";
export type ChecklistOption = { value: string; label: string };
export default function ChecklistFilter({
  label,
  options,
  value,
  onChange,
  allLabel = "Todas",
  disabled = false,
}: {
  label: string;
  options: ChecklistOption[];
  value: string[] | undefined;
  onChange: (value: string[] | undefined) => void;
  allLabel?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState(""),
    [alignEnd, setAlignEnd] = useState(false);
  const ref = useRef<HTMLDivElement>(null),
    master = useRef<HTMLInputElement>(null);
  const id = useId();
  const all = value === undefined;
  const selected = value ?? [];
  const merged = [
    ...options,
    ...(value ?? [])
      .filter((v) => !options.some((o) => o.value === v))
      .map((v) => ({ value: v, label: v })),
  ];
  const checked = (v: string) => all || selected.includes(v);
  const count = merged.filter((o) => checked(o.value)).length;
  useEffect(() => {
    if (master.current) master.current.indeterminate = !all && count > 0;
  }, [all, count, merged.length, open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const normalized = (s: string) =>
    s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR");
  const visible = merged.filter((o) =>
    normalized(o.label).includes(normalized(search.trim())),
  );
  const text = all
    ? allLabel
    : selected.length === 0
      ? "Selecione uma opção"
      : selected.length === 1
        ? (merged.find((o) => o.value === selected[0])?.label ?? selected[0])
        : `${selected.length} selecionadas`;
  return (
    <div
      className="fv-checklist"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <span id={`${id}-label`} className="fv-checklist-label">
        {label}
      </span>
      <button
        type="button"
        className="fv-checklist-trigger"
        disabled={disabled}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open}
        aria-controls={`${id}-options`}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setAlignEnd(
            rect.left + Math.max(rect.width, 260) > window.innerWidth - 16,
          );
          setSearch("");
          setOpen((v) => !v);
        }}
      >
        <span id={`${id}-value`}>{text}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          className={`fv-checklist-popup${alignEnd ? " fv-checklist-popup-end" : ""}`}
          id={`${id}-options`}
          role="group"
          aria-labelledby={`${id}-label`}
        >
          <input
            type="search"
            aria-label={`Buscar ${label.toLocaleLowerCase("pt-BR")}`}
            placeholder="Buscar opção"
            value={search}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            onChange={(e) => setSearch(e.target.value)}
          />
          <label className="fv-checklist-option">
            <input
              ref={master}
              type="checkbox"
              checked={all}
              onChange={(e) => onChange(e.target.checked ? undefined : [])}
            />
            Selecionar todas
          </label>
          <div className="fv-checklist-options">
            {visible.map((o) => (
              <label key={o.value} className="fv-checklist-option">
                <input
                  type="checkbox"
                  checked={checked(o.value)}
                  onChange={(e) => {
                    const current = all ? merged.map((o) => o.value) : selected;
                    onChange(
                      e.target.checked
                        ? [...new Set([...current, o.value])]
                        : current.filter((v) => v !== o.value),
                    );
                  }}
                />
                {o.label}
              </label>
            ))}
            {!visible.length && <p>Nenhuma opção encontrada.</p>}
          </div>
          <button type="button" onClick={() => setOpen(false)}>
            Concluir seleção
          </button>
        </div>
      )}
    </div>
  );
}
