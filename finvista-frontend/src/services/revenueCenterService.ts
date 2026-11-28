import { API_URL } from "../config/api";
import { apiFetch } from "../config/http";
import type { RevenueRule } from "./financialViewService";
export interface RevenueSettings {
  regra: RevenueRule;
  disponiveis: string[];
  podeEditar: boolean;
}
export async function revenueSettings(
  signal?: AbortSignal,
): Promise<RevenueSettings> {
  const r = await apiFetch(`${API_URL}/api/receita/centros`, {
    credentials: "include",
    cache: "no-store",
    signal,
  });
  if (!r.ok)
    throw new Error(
      "Não foi possível consultar os centros de receita. Confira a atualização do servidor e a migração do banco.",
    );
  return r.json();
}
export async function saveRevenueSettings(
  data: RevenueSettings,
  centros: string[],
  automatico = false,
): Promise<RevenueSettings> {
  const r = await apiFetch(`${API_URL}/api/receita/centros`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clienteId: data.regra.clienteId,
      versao: data.regra.versao,
      centros,
      automatico,
    }),
  });
  if (!r.ok) {
    const message =
      r.status === 409
        ? "A empresa ou a configuração mudou. Atualize a página antes de salvar."
        : r.status === 403
          ? "Somente administradores podem configurar receitas."
          : "Não foi possível salvar. Selecione centros operacionais disponíveis nesta empresa.";
    throw new Error(message);
  }
  return r.json();
}
