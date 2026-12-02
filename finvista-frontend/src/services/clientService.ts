import { apiFetch } from "../config/http";
import { API_URL } from "../config/api";

export interface Cliente {
  id: number;
  nome: string;
  ativo: boolean;
  plano?: "ESSENCIAL" | "PREMIUM";
  dataCriacao: string;
  dataModificacao?: string | null;
}

interface ApiErrorResponse {
  mensagem?: string;
  erro?: string;
  message?: string;
}

async function lerErro(
  response: Response,
  mensagemPadrao: string,
): Promise<never> {
  let mensagem = mensagemPadrao;

  try {
    const data = (await response.json()) as ApiErrorResponse;

    if (data.mensagem) {
      mensagem = data.mensagem;
    } else if (data.erro) {
      mensagem = data.erro;
    } else if (data.message) {
      mensagem = data.message;
    }
  } catch {
    // Mantém a mensagem padrão caso a resposta não seja JSON.
  }

  throw new Error(mensagem);
}

export async function listarClientes(): Promise<Cliente[]> {
  const response = await apiFetch(`${API_URL}/api/clientes`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    return lerErro(response, "Não foi possível carregar os clientes.");
  }

  return (await response.json()) as Cliente[];
}

export async function listarEmpresasVinculadas(
  signal: AbortSignal,
  usuarioId?: number,
): Promise<Cliente[]> {
  const response = await apiFetch(
    `${API_URL}/api/clientes/vinculadas${usuarioId == null ? "" : `/${usuarioId}`}`,
    {
      credentials: "include",
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok)
    return lerErro(response, "Não foi possível consultar os vínculos.");
  return response.json();
}

export async function obterClienteAtual(): Promise<Cliente | null> {
  const response = await apiFetch(`${API_URL}/api/clientes/contexto`, {
    method: "GET",
    credentials: "include",
  });

  if (response.status === 204) {
    return null;
  }

  if (response.ok) {
    return (await response.json()) as Cliente;
  }

  return lerErro(response, "Não foi possível obter o cliente atual.");
}

export async function selecionarCliente(clienteId: number): Promise<Cliente> {
  const response = await apiFetch(
    `${API_URL}/api/clientes/contexto/${clienteId}`,
    {
      method: "POST",
      credentials: "include",
    },
  );

  if (!response.ok) {
    return lerErro(response, "Não foi possível selecionar o cliente.");
  }

  return (await response.json()) as Cliente;
}

export async function limparClienteAtual(): Promise<void> {
  const response = await apiFetch(`${API_URL}/api/clientes/contexto`, {
    method: "DELETE",
    credentials: "include",
  });

  if (!response.ok && response.status !== 204) {
    return lerErro(response, "Não foi possível limpar o cliente selecionado.");
  }
}
