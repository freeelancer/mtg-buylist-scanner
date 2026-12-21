import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { CardEntry } from '../components/CardEntry';
import { colors } from '../components/theme';
import { VersionPicker } from '../components/VersionPicker';
import { type Bucket, bucketOf, formatPrice, priceOf, setQuantity, setVersion, summarize } from '../lists/model';

const TITLES: Record<Bucket, string> = { above: 'Buying', below: 'Below min', notBuying: 'Not buying' };
const ignore = () => {};

/** Every saved card, split into the three lists. */
export default function ListsScreen() {
  const { catalog, prices, lists } = useAppData();
  const { state } = lists;
  const [chosen, setChosen] = useState<Bucket>('above');
  const [pickingId, setPickingId] = useState<number>();
  const priceMap = prices.data?.prices;
  const summary = useMemo(() => priceMap && summarize(state, priceMap), [state, priceMap]);

  const tabs: Bucket[] = state.minimum > 0 ? ['above', 'below', 'notBuying'] : ['above', 'notBuying'];
  const tab = tabs.includes(chosen) ? chosen : 'above';
  // Without prices nothing can be sorted yet, so show every card.
  const entries = useMemo(
    () => (priceMap ? state.entries.filter((e) => bucketOf(priceOf(priceMap, e), state.minimum) === tab) : state.entries),
    [state, priceMap, tab],
  );
  const picking = state.entries.find((e) => e.id === pickingId);
  const pickingName = picking && catalog?.find(picking.uuid)?.nameId;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.row}>
          <Button label="Back to scan" onPress={() => router.back()} />
          <View style={styles.fill} />
          <Button label="Undo" disabled={!lists.canUndo} onPress={lists.undo} />
        </View>
        {summary ? (
          <>
            <View style={styles.row}>
              {tabs.map((b) => (
                <Button key={b} label={`${TITLES[b]} (${summary.counts[b]})`} selected={b === tab} onPress={() => setChosen(b)} />
              ))}
            </View>
            <Text style={styles.muted}>
              {state.minimum > 0 ? `Buying at ${formatPrice(state.minimum)} or more` : 'Buying'}: {formatPrice(summary.value)} in total
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>Prices are not loaded yet, so all cards are shown together.</Text>
        )}
        {lists.error && <Text style={styles.error}>{lists.error}</Text>}
        <FlatList
          data={entries}
          keyExtractor={(e) => String(e.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>{lists.ready ? 'No cards here yet.' : 'Loading your cards...'}</Text>}
          ListFooterComponent={<Text style={styles.muted}>Version {Constants.expoConfig?.version}</Text>}
          renderItem={({ item }) => {
            const printing = catalog?.find(item.uuid)?.printing;
            return (
              <View style={styles.card}>
                {printing ? (
                  <CardEntry
                    entry={item}
                    printing={printing}
                    askArt={item.artUnknown}
                    prices={priceMap}
                    minimum={state.minimum}
                    onQuantity={(quantity) => lists.change(setQuantity(lists.get().state, item.id, quantity))}
                    onEditing={ignore}
                    onVersion={() => setPickingId(item.id)}
                  />
                ) : (
                  <Text style={styles.empty}>{catalog ? `Unknown card x${item.quantity}` : 'Loading card...'}</Text>
                )}
                <Button label="Delete" accessibilityLabel={`Delete ${printing?.name ?? 'card'}`} onPress={() => lists.change(setQuantity(lists.get().state, item.id, 0))} />
              </View>
            );
          }}
        />
      </KeyboardAvoidingView>
      {picking && catalog && pickingName !== undefined && (
        <VersionPicker
          printings={catalog.printings(pickingName)}
          selected={picking}
          askArt={picking.artUnknown}
          prices={priceMap}
          onPick={(version) => {
            lists.change(setVersion(lists.get().state, picking.id, version).state);
            setPickingId(undefined);
          }}
          onClose={() => setPickingId(undefined)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8 },
  list: { padding: 8, gap: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 12, gap: 8 },
  empty: { color: colors.text, fontSize: 16, padding: 24, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, paddingHorizontal: 12 },
  error: { color: colors.error, fontSize: 13, paddingHorizontal: 12 },
});
