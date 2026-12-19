import { createContext, useContext } from "react";
import { type Catalog } from "../lib/repository";
import { professionals, services } from "../data/salon";
export const example: Catalog = {
  services,
  staff: professionals,
  rules: { notice_minutes: 0, horizon_days: 120 },
};
export const CatalogContext = createContext<Catalog>(example);
export const useCatalog = () => useContext(CatalogContext);
