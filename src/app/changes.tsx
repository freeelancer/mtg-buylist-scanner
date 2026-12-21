import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { BUCKET_COLOR, colors } from '../components/theme';
import { formatChange, formatPrice } from '../lists/model';
import { priceChanges } from '../lists/priceChanges';

const one = (cents: number | undefined) => (cents === undefined ? 'not buying' : formatPrice(cents));
const colorOf = (cents: number) => (cents > 0 ? BUCKET_COLOR.above : cents < 0 ? colors.error : colors.muted);

/** What a saved list was worth when it was saved, and which cards changed the most. */
export default function ChangesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { catalog, prices, lists } = useAppData();
  const list = lists.state.saved.find((l) => String(l.id) === id);
  const today = prices.data;
  const changes = useMemo(() => list && today && priceChanges(list, today.prices), [list, today]);
  const sections = changes
    ? [
        { title: 'Biggest rises', data: changes.rises },
        { title: 'Biggest drops', data: changes.drops },
      ].filter((s) => s.data.length)
    : [];
  const difference = changes ? changes.now - changes.before : 0;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.row}>
        <Button label="Back" onPress={() => router.back()} />
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {list?.name ?? 'Price changes'}
        </Text>
      </View>
      {changes && today && (
        <View style={styles.summary}>
          <Text style={styles.text}>
            Saved with prices from {changes.since}: {formatPrice(changes.before)}
          </Text>
          <Text style={styles.text}>
            Now, prices from {today.date}: {formatPrice(changes.now)}
          </Text>
          <Text style={[styles.total, { color: colorOf(difference) }]}>{formatChange(difference)}</Text>
          <Text style={styles.muted}>Counts every card being bought, including those below your minimum.</Text>
        </View>
      )}
      <SectionList
        sections={sections}
        keyExtractor={(c) => String(c.entry.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {!list
              ? 'This list no longer exists.'
              : !today
                ? 'Prices are not loaded yet.'
                : changes
                  ? 'No prices have changed.'
                  : 'This list was saved before price changes were recorded. Open it with Edit and save it again to start from today.'}
          </Text>
        }
        renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
        renderItem={({ item: { entry, before, now, total } }) => {
          const p = catalog?.find(entry.uuid)?.printing;
          return (
            <View style={styles.item}>
              <View style={styles.fill}>
                <Text style={styles.name}>
                  {p?.name ?? 'Unknown card'}
                  {entry.quantity > 1 ? ` x${entry.quantity}` : ''}
                </Text>
                <Text style={styles.muted}>
                  {p ? `${p.setName} #${p.number}, ` : ''}
                  {entry.finish}
                </Text>
                <Text style={styles.text}>
                  {one(before)} → {one(now)}
                </Text>
              </View>
              <Text style={[styles.name, { color: colorOf(total) }]}>{formatChange(total)}</Text>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 },
  title: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '700' },
  summary: { paddingHorizontal: 12, paddingBottom: 8, gap: 4 },
  total: { fontSize: 24, fontWeight: '700' },
  list: { padding: 8, gap: 8 },
  section: { color: colors.text, backgroundColor: colors.background, fontSize: 17, fontWeight: '700', paddingVertical: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.surface },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  text: { color: colors.text, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  empty: { color: colors.text, fontSize: 16, padding: 24, textAlign: 'center' },
});
