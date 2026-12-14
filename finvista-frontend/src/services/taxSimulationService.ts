import { API_URL } from "../config/api";
import { apiFetch } from "../config/http";

export type TaxRegime = "REGULAR" | "SIMPLES";
export const annexes = [
  "anexoI",
  "anexoII",
  "anexoIII",
  "anexoIV",
  "anexoV",
] as const;
export type Annex = (typeof annexes)[number];
export type RatePair = { pCBSSN: string; pIBSSN: string };
export interface TaxRequest {
  regime: TaxRegime;
  data: string;
  documento: number;
  baseCalculo: string;
  classificacao: string;
  ncm?: string;
  nbs?: string;
  uf?: string;
  municipio?: number;
  cst?: string;
  aliquotas?: { cbs: string; ibsEstadual: string; ibsMunicipal: string };
  atividade?: string;
  fatorR?: boolean;
  simples?: Partial<Record<Annex, RatePair>>;
  escopoConfirmado: boolean;
}
export interface TaxResult {
  empresaId: number;
  id: string;
  calculadoEm: string;
  regime: TaxRegime;
  estado: "ESTIMATIVA" | "NAO_CALCULADO";
  cbs: number | null;
  ibs: number | null;
  total: number | null;
  versaoApp: string;
  versaoBase: string;
  entrada: TaxRequest;
  detalhes: unknown;
  avisos: string[];
}
async function request<T>(
  body: TaxRequest | undefined,
  signal: AbortSignal,
): Promise<T> {
  const response = await apiFetch(`${API_URL}/api/simulacao-tributaria`, {
    method: body ? "POST" : "GET",
    credentials: "include",
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    let message =
      response.status === 403
        ? "Este recurso exige uma empresa Premium e uma sessão válida."
        : "Não foi possível consultar a simulação. Confira os serviços locais.";
    try {
      const error = await response.json();
      message = error.mensagem || error.message || error.detail || message;
    } catch {
      /* Resposta sem JSON. */
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}
export const taxStatus = (signal: AbortSignal) =>
  request<{ habilitada: boolean; empresaId: number }>(undefined, signal);
export const calculateTax = (body: TaxRequest, signal: AbortSignal) =>
  request<TaxResult>(body, signal);
