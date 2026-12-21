import Constants from 'expo-constants';
import { type Href, router } from 'expo-router';
import * as Updates from 'expo-updates';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { PriceStatus } from '../components/PriceStatus';
import { colors } from '../components/theme';
import { UpdateNotice } from '../components/UpdateNotice';
import { countCopies } from '../lists/backup';
import { countPiles, formatPrice } from '../lists/model';

/** Tells an update apart from the version that was installed. */
const updated = Updates.isEmbeddedLaunch ? undefined : Updates.createdAt;
const version = `Version ${Constants.expoConfig?.version}${updated ? `, updated ${updated.toLocaleString()}` : ''}`;

/** The first screen: where to go, and what the current cards are worth. */
export default function HomeScreen() {
  const { catalog, catalogError, cards, prices, lists } = useAppData();
  const { state, ready } = lists;
  const priceMap = prices.data?.prices;
  const piles = useMemo(() => priceMap && countPiles(state.entries, state, priceMap), [state, priceMap]);
  const total = countCopies(state.entries);
  const problem = catalogError ?? lists.error;

  const current = !ready ? 'Loading your cards...' : !total ? 'No cards yet' : piles ? `${total} cards: sell ${piles.sell} (${formatPrice(piles.value)}), keep ${piles.keep}` : `${total} cards`;
  const savedCount = state.saved.length;
  const places: { title: string; note: string; to: Href }[] = [
    { title: 'Scan cards', note: 'Use the camera', to: '/scan' },
    { title: 'Add a card by name', note: 'For cards that will not scan', to: '/add' },
    { title: 'Current cards', note: current, to: '/lists' },
    { title: 'Saved lists', note: !ready ? 'Loading your lists...' : savedCount ? `${savedCount} saved` : 'None yet', to: '/saved' },
  ];

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          MTG Buylist Scanner
        </Text>
        <UpdateNotice />
        {problem && <Text style={styles.error}>{problem}</Text>}
        {places.map(({ title, note, to }, i) => (
          <Pressable
            key={title}
            accessibilityRole="button"
            style={({ pressed }) => [styles.place, i === 0 && styles.main, pressed && styles.pressed]}
            onPress={() => router.push(to)}
          >
            <Text style={[styles.name, i === 0 && styles.mainText]}>{title}</Text>
            <Text style={[styles.note, i === 0 && styles.mainText]}>{note}</Text>
          </Pressable>
        ))}
        <View style={styles.status}>
          <PriceStatus />
        </View>
        <Text style={styles.small}>{cards.update ?? (cards.date ? `Cards up to ${cards.date}` : catalog || catalogError ? '' : 'Loading cards...')}</Text>
        <Text style={styles.small}>{version}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12 },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', paddingVertical: 12 },
  place: { padding: 18, borderRadius: 14, gap: 4, backgroundColor: colors.surface },
  main: { backgroundColor: colors.text, paddingVertical: 28 },
  mainText: { color: colors.background },
  pressed: { opacity: 0.6 },
  name: { color: colors.text, fontSize: 20, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 14 },
  status: { flexDirection: 'row', paddingTop: 8 },
  small: { color: colors.muted, fontSize: 12 },
  error: { color: colors.error, fontSize: 14 },
});
