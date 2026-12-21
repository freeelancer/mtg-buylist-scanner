import { StyleSheet, Text, View } from 'react-native';
import { useAppData } from '../AppData';
import { Button } from './Button';
import { colors } from './theme';

/** Says which day's prices are in use, with a retry when updating them failed. */
export function PriceStatus() {
  const { prices } = useAppData();
  const { data, progress, error } = prices;
  const text =
    progress !== undefined
      ? `Downloading prices ${Math.round(progress * 100)}%`
      : error
        ? `${data ? `Prices from ${data.date}. ` : ''}Update failed: ${error}`
        : data
          ? `Card Kingdom prices from ${data.date}`
          : 'Checking prices...';
  return (
    <View style={styles.row}>
      <Text style={styles.text}>{text}</Text>
      {error && <Button label="Retry" onPress={prices.refresh} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { flex: 1, color: colors.muted, fontSize: 12 },
});
