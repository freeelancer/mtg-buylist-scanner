import { normalizeName } from './normalize.ts';

type Text = string | null | undefined;
/** Lists are arrays in MTGJSON's JSON files and comma-separated text in its CSV files. */
type List = string[] | string | null | undefined;

/** The parts used of an MTGJSON card, from either file type. */
export interface SourceCard {
  uuid: string;
  name: string;
  number: string;
  language: string;
  layout: string;
  side?: Text;
  artist?: Text;
  borderColor?: Text;
  frameVersion?: Text;
  faceName?: Text;
  faceFlavorName?: Text;
  flavorName?: Text;
  facePrintedName?: Text;
  printedName?: Text;
  availability?: List;
  finishes?: List;
  frameEffects?: List;
  promoTypes?: List;
}

export interface SourceIds {
  scryfallId?: Text;
  scryfallIllustrationId?: Text;
  cardKingdomId?: Text;
  cardKingdomFoilId?: Text;
  cardKingdomEtchedId?: Text;
}

export interface ConvertedCard {
  name: string;
  /** Titles this card may be recognised by. */
  aliases: string[];
  /** Absent for the back of a card, which only adds a title. */
  printing?: {
    uuid: string;
    number: string;
    artist: string;
    scryfallId: string;
    finishes: number;
    label: string;
    onCk: boolean;
    /** Scryfall's artwork id without dashes; empty when unknown. */
    art: string;
  };
}

const list = (value: List) => (Array.isArray(value) ? value : (value ?? '').split(',').map((v) => v.trim()).filter(Boolean));
/** Faces whose name is printed as a title, so either one may be scanned. */
const TITLED_BACKS = new Set(['transform', 'modal_dfc', 'split', 'aftermath', 'flip', 'reversible_card', 'meld']);
const HIDDEN_LABELS = new Set(['boosterfun', 'legendary', 'enchantment', 'nyxtouched', 'fandfc', 'compasslanddfc', 'sunmoondfc', 'originpwdfc', 'mooneldrazidfc', 'waxingandwaningmoondfc', 'convertdfc', 'miracle', 'tombstone', 'draft', 'devoid', 'companion', 'snow', 'lesson']);

function labelFor(card: SourceCard, year: number): string {
  const parts: string[] = [];
  if (card.borderColor === 'borderless') parts.push('borderless');
  if (card.frameVersion === '1997' && year >= 2015) parts.push('retro frame');
  for (const tag of [...list(card.frameEffects), ...list(card.promoTypes)]) {
    if (HIDDEN_LABELS.has(tag) || parts.includes(tag)) continue;
    parts.push(tag.replace(/^extendedart$/, 'extended art').replace(/(.)foil$/, '$1 foil'));
  }
  return parts.join(', ');
}

/** Turns an MTGJSON card into what the app stores, or undefined when it is not a paper card worth keeping. */
export function convertCard(card: SourceCard, ids: SourceIds, year: number, isBought: boolean): ConvertedCard | undefined {
  if (!list(card.availability).includes('paper')) return undefined;
  const onCk = Boolean(ids.cardKingdomId || ids.cardKingdomFoilId || ids.cardKingdomEtchedId) || isBought;
  if (card.language !== 'English' && !onCk) return undefined;
  const front = !card.side || card.side === 'a';
  if (!front && !TITLED_BACKS.has(card.layout)) return undefined;

  const titles = [card.faceName || card.name, card.faceFlavorName, card.flavorName, card.facePrintedName, card.printedName];
  const aliases = [...new Set(titles.map((t) => normalizeName(t ?? '')).filter(Boolean))];
  const converted: ConvertedCard = { name: card.name, aliases };
  const has = list(card.finishes);
  const finishes = (has.includes('nonfoil') ? 1 : 0) | (has.includes('foil') ? 2 : 0) | (has.includes('etched') ? 4 : 0);
  if (front && finishes) {
    converted.printing = {
      uuid: card.uuid,
      number: card.number,
      artist: card.artist ?? '',
      scryfallId: ids.scryfallId ?? '',
      finishes,
      label: labelFor(card, year),
      onCk,
      art: (ids.scryfallIllustrationId ?? '').replaceAll('-', ''),
    };
  }
  return converted;
}
