/** Scryfall refuses requests that carry a networking library's default name. */
const HEADERS = { 'User-Agent': 'CardScannerApp/1.0', Accept: 'image/jpeg' };

/** Address and headers for a card picture; fits both fetch and expo-image. */
export const cardImage = (scryfallId: string, size: 'small' | 'normal' | 'large') => ({
  uri: `https://cards.scryfall.io/${size}/front/${scryfallId[0]}/${scryfallId[1]}/${scryfallId}.jpg`,
  headers: HEADERS,
});
