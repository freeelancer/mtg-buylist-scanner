import { StyleSheet, Text, View } from 'react-native';
import { SORT_ORDERS, type SortOrder } from '../lists/model';
import { Button } from './Button';
import { colors } from './theme';

const LABEL: Record<SortOrder, string> = { recent: 'Recent', name: 'Name', price: 'Price', set: 'Set' };

export function SortPicker({ value, onChange }: { value: SortOrder; onChange: (order: SortOrder) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>Sort</Text>
      {SORT_ORDERS.map((o) => (
        <Button key={o} label={LABEL[o]} accessibilityLabel={`Sort by ${LABEL[o]}`} selected={o === value} onPress={() => onChange(o)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
});
