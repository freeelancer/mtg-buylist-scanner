export type Finish = 'nonfoil' | 'foil' | 'etched';
export const FINISHES: readonly Finish[] = ['nonfoil', 'foil', 'etched'];
/** Bit used for each finish in the catalogue database. */
export const FINISH_BIT: Record<Finish, number> = { nonfoil: 1, foil: 2, etched: 4 };

/** One physical printing of a card (set + collector number). */
export interface Printing {
  uuid: string;
  name: string;
  setCode: string;
  setName: string;
  year: number;
  /** Release date of the set, e.g. "2022-02-18". */
  released: string;
  number: string;
  artist: string;
  /** Printings sharing this number share the same artwork. */
  artId: number;
  scryfallId: string;
  finishes: Finish[];
  /** e.g. "borderless, showcase"; empty for a regular printing. */
  label: string;
  /** False when MTGJSON has no Card Kingdom product for this printing. */
  onCardKingdom: boolean;
}

/** Card Kingdom buy prices in cents. A missing finish means "not buying". */
export type BuyPrices = Partial<Record<Finish, number>>;
