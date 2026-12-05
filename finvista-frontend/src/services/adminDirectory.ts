import type { Cliente } from "./clientService";
import type { AdminUser } from "./adminRegistrationService";
export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
export function companyMatches(c: Cliente, q: string) {
  const needle = normalize(q);
  return [c.nome, String(c.id), `#${c.id}`].some((v) =>
    normalize(v).includes(needle),
  );
}
export function userMatches(u: AdminUser, q: string) {
  const needle = normalize(q);
  return [u.nome, u.email, String(u.id)].some((v) =>
    normalize(v).includes(needle),
  );
}
export function belongsTo(u: AdminUser, id: string) {
  return (
    !id ||
    u.clienteId === Number(id) ||
    (u.empresasAdicionais ?? []).includes(Number(id))
  );
}
export function sortDirectory<
  T extends { id: number; nome: string; dataModificacao?: string | null },
>(rows: T[], order: string): T[] {
  return [...rows].sort((a, b) => {
    const names =
      a.nome.localeCompare(b.nome, "pt-BR", {
        sensitivity: "base",
        numeric: true,
      }) || a.id - b.id;
    if (order === "AZ") return names;
    if (order === "ZA") return -names;
    const da = a.dataModificacao ? Date.parse(a.dataModificacao) : NaN,
      db = b.dataModificacao ? Date.parse(b.dataModificacao) : NaN;
    if (!Number.isFinite(da) && !Number.isFinite(db)) return names;
    if (!Number.isFinite(da)) return 1;
    if (!Number.isFinite(db)) return -1;
    return (order === "RECENTES" ? db - da : da - db) || names;
  });
}
export function directoryPage<T>(rows: T[], page: number, size = 7) {
  const pages = Math.max(1, Math.ceil(rows.length / size)),
    current = Math.max(0, Math.min(page, pages - 1));
  return {
    rows: rows.slice(current * size, (current + 1) * size),
    pages,
    current,
    start: rows.length ? current * size + 1 : 0,
    end: Math.min(rows.length, (current + 1) * size),
    total: rows.length,
  };
}
export const modificationLabel = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Não registrada";
export const initial = (name: string) =>
  Array.from(name.trim())[0]?.toLocaleUpperCase("pt-BR") ?? "?";
