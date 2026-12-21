import type { BuyPrices } from '../types';

export interface BuylistData {
  /** ISO date the prices are for. */
  date: string;
  /** Buy prices by MTGJSON printing id. Printings that are absent are not being bought. */
  prices: Map<string, BuyPrices>;
}

/** Where buy prices come from. Swap the implementation to use another feed. */
export interface BuylistSource {
  /** Date of the newest data available, without downloading it all. */
  latestDate(): Promise<string>;
  fetch(onProgress: (fraction: number) => void): Promise<BuylistData>;
}
