import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as Updates from 'expo-updates';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { CardEntry } from '../components/CardEntry';
import { ExportSheet } from '../components/ExportSheet';
import { NameSheet } from '../components/NameSheet';
import { colors } from '../components/theme';
import { VersionPicker } from '../components/VersionPicker';
import { type Bucket, bucketOf, countPiles, formatPrice, priceOf, setPile, setQuantity, setVersion, summarize } from '../lists/model';
import { defaultName, saveList } from '../lists/savedLists';
import { sortEntries } from '../lists/sort';

const TITLES: Record<Bucket, string> = { above: 'Buying', below: 'Below min', notBuying: 'Not buying' };
const ignore = () => {};
/** Tells an update apart from the version that was installed. */
const updated = Updates.isEmbeddedLaunch ? undefined : Updates.createdAt;
const version = `Version ${Constants.expoConfig?.version}${updated ? `, updated ${updated.toLocaleString()}` : ''}`;

/** Every saved card, split into the three lists. */
export default function ListsScreen() {
  const { catalog, cards, prices, lists } = useAppData();
  const { state } = lists;
  const [chosen, setChosen] = useState<Bucket>('above');
  const [pickingId, setPickingId] = useState<number>();
  const [sheet, setSheet] = useState<'save' | 'export'>();
  const priceMap = prices.data?.prices;
  const summary = useMemo(() => priceMap && summarize(state, priceMap), [state, priceMap]);
  const piles = useMemo(() => priceMap && countPiles(state.entries, state, priceMap), [state, priceMap]);

  const tabs: Bucket[] = state.minimum > 0 ? ['above', 'below', 'notBuying'] : ['above', 'notBuying'];
  const tab = tabs.includes(chosen) ? chosen : 'above';
  const sorted = useMemo(
    () => (catalog ? sortEntries(state.entries, (uuid) => catalog.find(uuid)?.printing) : state.entries),
    [state.entries, catalog],
  );
  // Without prices nothing can be sorted yet, so show every card.
  const entries = useMemo(
    () => (priceMap ? sorted.filter((e) => bucketOf(priceOf(priceMap, e), state.minimum) === tab) : sorted),
    [sorted, state.minimum, priceMap, tab],
  );
  const save = (startNew: boolean) => (name: string) => {
    lists.change(saveList(lists.get().state, name, sorted, startNew, new Date(), prices.data));
    setSheet(undefined);
  };
  const footer = `${version}. ${cards.update ?? (cards.date ? `Cards up to ${cards.date}.` : '')}`;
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
        <View style={styles.row}>
          <Button label="Add card" onPress={() => router.push('/add')} />
          <Button label="Save" disabled={!sorted.length} onPress={() => setSheet('save')} />
          <Button label="Export" disabled={!sorted.length} onPress={() => setSheet('export')} />
          <Button label={`Saved lists (${state.saved.length})`} onPress={() => router.push('/saved')} />
        </View>
        {summary && piles ? (
          <>
            <View style={styles.row}>
              {tabs.map((b) => (
                <Button key={b} label={`${TITLES[b]} (${summary.counts[b]})`} selected={b === tab} onPress={() => setChosen(b)} />
              ))}
            </View>
            <View style={styles.row}>
              <Text style={[styles.piles, styles.fill]}>
                Sell {piles.sell} ({formatPrice(piles.value)}), keep {piles.keep}
              </Text>
              <Button label="Sell all" selected={state.sellAll} disabled={!lists.ready} onPress={() => lists.configure({ sellAll: !state.sellAll })} />
            </View>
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
          ListFooterComponent={<Text style={styles.muted}>{footer}</Text>}
          renderItem={({ item }) => {
            const printing = catalog?.find(item.uuid)?.printing;
            return (
              <View style={styles.card}>
                {printing ? (
                  <CardEntry
                    entry={item}
                    printing={printing}
                    prices={priceMap}
                    rules={state}
                    onQuantity={(quantity) => lists.change(setQuantity(lists.get().state, item.id, quantity))}
                    onPile={(pile) => lists.change(setPile(lists.get().state, item.id, pile))}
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
      {sheet === 'save' && (
        <NameSheet
          title="Save these cards"
          actions={[
            { label: 'Save and start a new list', run: save(true) },
            { label: 'Save and keep the cards here', run: save(false) },
          ]}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'export' && <ExportSheet name={defaultName(new Date())} entries={state.entries} onClose={() => setSheet(undefined)} />}
      {picking && catalog && pickingName !== undefined && (
        <VersionPicker
          printings={catalog.printings(pickingName)}
          selected={picking}
          prices={priceMap}
          onPick={(version, count) => {
            lists.change(setVersion(lists.get().state, picking.id, version, { count }).state);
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
  piles: { color: colors.text, fontSize: 16, fontWeight: '600' },
  empty: { color: colors.text, fontSize: 16, padding: 24, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, paddingHorizontal: 12 },
  error: { color: colors.error, fontSize: 13, paddingHorizontal: 12 },
});
