import { createContext, useContext } from "react";
export interface PlanAccess {
  premium: boolean;
  loading: boolean;
  error: string;
  refresh: () => void;
}
export const PlanAccessContext = createContext<PlanAccess>({
  premium: false, loading: true, error: "", refresh: () => {},
});
export const usePlanAccess = () => useContext(PlanAccessContext);
