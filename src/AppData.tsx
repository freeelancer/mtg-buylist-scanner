import { createContext, type ReactNode, use } from 'react';
import { type PricesState, usePrices } from './buylist/usePrices';
import { type CatalogState, useCatalog } from './catalog/useCatalog';
import { type Lists, useLists } from './lists/useLists';

interface AppData {
  catalog?: CatalogState['catalog'];
  catalogError?: string;
  /** How up to date the cards are, and what is being added. */
  cards: Pick<CatalogState, 'date' | 'update'>;
  prices: PricesState;
  lists: Lists;
}

const Context = createContext<AppData | undefined>(undefined);

/** Shares the card names, prices and scanned cards between screens. */
export function AppDataProvider({ children }: { children: ReactNode }) {
  const prices = usePrices();
  const { catalog, error: catalogError, date, update } = useCatalog(prices.data);
  const lists = useLists();
  return <Context value={{ catalog, catalogError, cards: { date, update }, prices, lists }}>{children}</Context>;
}

export function useAppData(): AppData {
  const data = use(Context);
  if (!data) throw new Error('useAppData needs AppDataProvider');
  return data;
}
