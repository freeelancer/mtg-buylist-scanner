import { FINISH_BIT, FINISHES, type Printing } from '../types';

const SELECT = `SELECT c.uuid, n.name, s.code AS setCode, s.name AS setName, s.year, s.released, c.number, c.artist,
  c.art_id AS artId, c.scryfall_id AS scryfallId, c.finishes, c.label, c.on_ck AS onCk
  FROM cards c JOIN names n ON n.id = c.name_id JOIN sets s ON s.id = c.set_id`;

export const PRINTINGS_BY_NAME = `${SELECT} WHERE c.name_id = ? ORDER BY s.released DESC, s.code, c.number`;
export const PRINTING_BY_UUID = `${SELECT} WHERE c.uuid = ?`;
export const ALL_ALIASES = 'SELECT alias, name_id AS nameId FROM aliases';
export const NAME_ID_BY_UUID = 'SELECT name_id AS nameId FROM cards WHERE uuid = ?';

export const CARDS_DATE = "SELECT value FROM meta WHERE key = 'date'";
export const SET_CARDS_DATE = "UPDATE meta SET value = ? WHERE key = 'date'";
export const ALL_SET_CHECKS = 'SELECT code, size, checked FROM set_checks';

export interface CardRow extends Omit<Printing, 'finishes' | 'onCardKingdom'> {
  finishes: number;
  onCk: number;
}

export function toPrinting({ finishes, onCk, ...row }: CardRow): Printing {
  return {
    ...row,
    finishes: FINISHES.filter((f) => finishes & FINISH_BIT[f]),
    onCardKingdom: onCk === 1,
  };
}
