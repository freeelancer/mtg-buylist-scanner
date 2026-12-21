import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { bucketOf, type Entry, formatPrice, MAX_QUANTITY, priceOf } from '../lists/model';
import type { BuyPrices, Printing } from '../types';
import { Button } from './Button';
import { DraftInput } from './DraftInput';
import { BUCKET_COLOR, colors, thumbnail } from './theme';

interface Props {
  entry: Entry;
  printing: Printing;
  /** The artworks could not be told apart. */
  askArt: boolean;
  prices?: Map<string, BuyPrices>;
  minimum: number;
  onQuantity: (quantity: number) => void;
  onEditing: (editing: boolean) => void;
  onVersion: () => void;
}

/** One scanned card with its price, version and quantity controls. */
export function CardEntry({ entry, printing, askArt, prices, minimum, onQuantity, onEditing, onVersion }: Props) {
  const price = prices && priceOf(prices, entry);
  const bucket = bucketOf(price, minimum);
  const verdict = !prices
    ? 'Prices not loaded yet'
    : price === undefined
      ? 'Not buying'
      : `Buying ${formatPrice(price)}${bucket === 'below' ? ', below minimum' : ''}`;
  return (
    <View style={styles.row}>
      <Image source={thumbnail(printing.scryfallId)} style={styles.image} contentFit="contain" accessibilityLabel={printing.name} />
      <View style={styles.details}>
        <Text style={styles.name} numberOfLines={1}>
          {printing.name}
        </Text>
        <Text style={[styles.verdict, { color: prices ? BUCKET_COLOR[bucket] : colors.muted }]} accessibilityLiveRegion="polite">
          {verdict}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Change version" style={styles.version} onPress={onVersion}>
          <Text style={styles.versionText} numberOfLines={2}>
            {printing.setName} #{printing.number}, {entry.finish} ▾
          </Text>
          {(askArt || entry.uncertain) && <Text style={styles.warning}>{askArt ? 'Check version: pick the artwork' : 'Check version'}</Text>}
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
