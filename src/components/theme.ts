import type { Bucket } from '../lists/model';

export const colors = {
  background: '#111',
  surface: '#1d1d1f',
  control: '#343438',
  text: '#f2f2f2',
  muted: '#a8a8ad',
  error: '#ff7b72',
};

export const BUCKET_COLOR: Record<Bucket, string> = { above: '#5fd38a', below: '#f0b84a', notBuying: '#a8a8ad' };

export const thumbnail = (scryfallId: string) => `https://cards.scryfall.io/small/front/${scryfallId[0]}/${scryfallId[1]}/${scryfallId}.jpg`;
