import { createContext, type ReactNode, use } from 'react';
import { type PricesState, usePrices } from './buylist/usePrices';
import { type Catalog, useCatalog } from './catalog/useCatalog';
import { type ListsStore, useLists } from './lists/useLists';

interface AppData {
  catalog?: Catalog;
  catalogError?: string;
  prices: PricesState;
  lists: ListsStore;
}

const Context = createContext<AppData | undefined>(undefined);

/** Shares the card names, prices and scanned cards between screens. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const { catalog, error: catalogError } = useCatalog();
  const prices = usePrices();
  const lists = useLists();
  return <Context value={{ catalog, catalogError, prices, lists }}>{children}</Context>;
}

export function useAppData(): AppData {
  const data = use(Context);
  if (!data) throw new Error('useAppData needs AppDataProvider');
  return data;
}
