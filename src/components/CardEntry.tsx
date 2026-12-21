import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cardImage } from '../catalog/cardImage';
import { bucketOf, type Entry, formatPrice, MAX_QUANTITY, type Pile, type PileRules, pileOf, priceOf } from '../lists/model';
import type { BuyPrices, Printing } from '../types';
import { Button } from './Button';
import { DraftInput } from './DraftInput';
import { BUCKET_COLOR, colors } from './theme';

interface Props {
  entry: Entry;
  printing: Printing;
  prices?: Map<string, BuyPrices>;
  rules: PileRules;
  onQuantity: (quantity: number) => void;
  onPile: (pile: Pile) => void;
  onEditing: (editing: boolean) => void;
  /** Without this the version is only shown. */
  onVersion?: () => void;
}

/** One scanned card with its price, version and quantity controls. */
export function CardEntry({ entry, printing, prices, rules, onQuantity, onPile, onEditing, onVersion }: Props) {
  const price = prices && priceOf(prices, entry);
  const bucket = bucketOf(price, rules.minimum);
  const pile = pileOf(entry, price, rules);
  const copies = entry.quantity > 1 ? ` (${entry.quantity})` : '';
  const verdict = !prices
    ? 'Prices not loaded yet'
    : price === undefined
      ? 'Not buying'
      : `Buying ${formatPrice(price)}${bucket === 'below' ? ', below minimum' : ''}`;
  return (
    <View style={styles.row}>
      <Image source={cardImage(printing.scryfallId, 'normal')} style={styles.image} contentFit="contain" accessibilityLabel={printing.name} />
      <View style={styles.details}>
        <Text style={styles.name} numberOfLines={1}>
          {printing.name}
        </Text>
        <Text style={[styles.verdict, { color: prices ? BUCKET_COLOR[bucket] : colors.muted }]} accessibilityLiveRegion="polite">
          {verdict}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Change version" disabled={!onVersion} style={styles.version} onPress={onVersion}>
          <Text style={styles.versionText} numberOfLines={2}>
            {printing.setName} #{printing.number}, {entry.finish}
            {onVersion ? ' ▾' : ''}
          </Text>
          {entry.uncertain && <Text style={styles.warning}>Check version</Text>}
        </Pressable>
        <View style={styles.quantity}>
          <Button label="-" accessibilityLabel="One fewer" onPress={() => onQuantity(entry.quantity - 1)} />
          <DraftInput
            key={entry.id}
            value={String(entry.quantity)}
            keyboardType="number-pad"
            accessibilityLabel="Quantity"
            onEditing={onEditing}
            onCommit={(text) => /^\d+$/.test(text.trim()) && onQuantity(Number(text))}
          />
          <Button label="+1" accessibilityLabel="One more" disabled={entry.quantity >= MAX_QUANTITY} onPress={() => onQuantity(entry.quantity + 1)} />
        </View>
        {rules.sellAll ? (
          <Text style={styles.versionText}>Sell all is on</Text>
        ) : (
          (prices || entry.pile) && (
            <View style={styles.quantity}>
              <Button label={`Sell${copies}`} selected={pile === 'sell'} onPress={() => onPile('sell')} />
              <Button label={`Keep${copies}`} selected={pile === 'keep'} onPress={() => onPile('keep')} />
            </View>
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  image: { width: 100, aspectRatio: 63 / 88, borderRadius: 6 },
  details: { flex: 1, gap: 4 },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  verdict: { fontSize: 17, fontWeight: '700' },
  version: { minHeight: 44, justifyContent: 'center' },
  versionText: { color: colors.text, fontSize: 14 },
  warning: { color: BUCKET_COLOR.below, fontSize: 13, fontWeight: '600' },
  quantity: { flexDirection: 'row', gap: 8 },
});
