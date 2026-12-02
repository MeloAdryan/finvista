import { useEffect, useState, useCallback } from "react";
import { API_URL } from "../config/api";
import type { PlanAccess } from "../contexts/planAccessContext";

export function useCompanyPlan(userId: number | undefined, admin: boolean,
  companyId: number | undefined, consolidated: boolean, enabled: boolean): PlanAccess {
  const key = JSON.stringify([userId, admin, companyId, consolidated, enabled]);
  const [result, setResult] = useState<{key:string; premium:boolean; error:string}|null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(v => v + 1), []);
  useEffect(() => {
    if (!enabled || !userId || admin || companyId == null) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const r = await fetch(`${API_URL}/api/acesso/plano?consolidado=${consolidated}`, {
          credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (!r.ok) throw new Error("Não foi possível verificar o plano. Tente novamente.");
        const d = await r.json();
        if (d.administrador !== false || typeof d.premium !== "boolean" || !Array.isArray(d.empresas)
          || !d.empresas.length || (!consolidated && (d.empresas.length !== 1 || d.empresas[0] !== companyId)))
          throw new Error("A empresa mudou. Atualize o acesso antes de continuar.");
        if (!controller.signal.aborted) setResult({key, premium:d.premium, error:""});
      } catch (e) {
        if (!controller.signal.aborted) setResult({key,premium:false,error:e instanceof Error?e.message:"Falha ao verificar o plano."});
      }
    })();
    return () => controller.abort();
  }, [key, userId, admin, companyId, consolidated, enabled, revision]);
  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);
  if (admin && enabled) return {premium:true,loading:false,error:"",refresh};
  const current = result?.key === key ? result : null;
  return {premium:current?.premium ?? false,loading:!current,error:current?.error ?? "",refresh};
}
