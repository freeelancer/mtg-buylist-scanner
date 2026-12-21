import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { ExportSheet } from '../components/ExportSheet';
import { NameSheet } from '../components/NameSheet';
import { colors } from '../components/theme';
import { applyBackup, countCopies, makeBackup, readBackup } from '../lists/backup';
import { formatChange, formatPrice, summarize } from '../lists/model';
import { priceChanges } from '../lists/priceChanges';
import { combineLists, defaultName, deleteLists, mergeEntries, renameList, reopenList } from '../lists/savedLists';
import { shareFile } from '../shareFile';

/** Saved lists: tick one or more to export, combine, edit or delete. */
export default function SavedScreen() {
  const { catalog, prices, lists } = useAppData();
  const { saved, entries, minimum } = lists.state;
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());
  const [sheet, setSheet] = useState<'combine' | 'export' | 'rename'>();
  const chosen = useMemo(() => saved.filter((l) => ticked.has(l.id)), [saved, ticked]);
  const priceMap = prices.data?.prices;
  const inScan = countCopies(entries);
  const [message, setMessage] = useState<string>();

  const toggle = (id: number) =>
    setTicked((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const ids = () => new Set(chosen.map((l) => l.id));
  const edit = () => {
    const [list] = chosen;
    const open = () => {
      lists.change(reopenList(lists.get().state, list.id));
      router.dismissTo('/lists');
    };
    if (!inScan) return open();
    Alert.alert('Add to your current cards?', `You have ${inScan} cards that are not in a saved list. "${list.name}" will be added to them.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Add', onPress: open },
    ]);
  };
  const remove = () =>
    Alert.alert('Delete saved lists?', chosen.map((l) => l.name).join('\n'), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => lists.change(deleteLists(lists.get().state, ids())) },
    ]);

  const attempt = (work: () => Promise<void>) => {
    setMessage(undefined);
    work().catch((e) => setMessage(e instanceof Error ? e.message : String(e)));
  };
  const backUp = () =>
    attempt(() => {
      const now = new Date();
      return shareFile(`MTG buylist backup ${defaultName(now).replace('Cards ', '')}`, 'json', makeBackup(lists.get().state, now), 'Save backup');
    });
  const restore = () =>
    attempt(async () => {
      const picked = await File.pickFileAsync();
      if (picked.canceled) return;
      const backup = readBackup(await picked.result.text());
      const now = lists.get().state;
      const describe = (s: typeof backup) => `${countCopies(s.entries)} scanned cards and ${s.saved.length} saved lists`;
      Alert.alert('Replace everything with this backup?', `The backup has ${describe(backup)}.\n\nIt replaces the ${describe(now)} on this phone. Undo brings them back until you close the app.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: () => {
            lists.change(applyBackup(lists.get().state, backup));
            setTicked(new Set());
            setMessage('Backup restored.');
          },
        },
      ]);
    });

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.row}>
        <Button label="Back" onPress={() => router.back()} />
        <Text style={styles.title} accessibilityRole="header">
          Saved lists
        </Text>
        <Button label="Undo" disabled={!lists.canUndo} onPress={lists.undo} />
      </View>
      <View style={styles.row}>
        <Button label="Back up" disabled={!lists.ready} onPress={backUp} />
        <Button label="Restore" disabled={!lists.ready} onPress={restore} />
        <Text style={[styles.muted, styles.fill]}>{message ?? 'A backup holds all cards and lists in one file.'}</Text>
      </View>
      {lists.error && <Text style={styles.error}>{lists.error}</Text>}
      <FlatList
        data={saved}
        keyExtractor={(l) => String(l.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No saved lists yet. Use Save on the Lists screen.</Text>}
        renderItem={({ item }) => {
          const on = ticked.has(item.id);
          const copies = countCopies(item.entries);
          const changes = priceMap && priceChanges(item, priceMap);
          const value = priceMap && summarize({ entries: item.entries, minimum }, priceMap).value;
          return (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={[styles.item, on && styles.ticked]} onPress={() => toggle(item.id)}>
              <Text style={styles.tick}>{on ? '☑' : '☐'}</Text>
              <View style={styles.fill}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.muted}>
                  {copies} cards, saved {new Date(item.savedAt).toLocaleDateString()}
                  {value !== undefined ? `, buying ${formatPrice(value)}` : ''}
                </Text>
                {changes && (
                  <Text style={styles.muted}>
                    Buy prices since {changes.since}: {formatChange(changes.now - changes.before)}
                  </Text>
                )}
              </View>
            </Pressable>
          );
        }}
      />
      <Text style={styles.muted}>{chosen.length ? `${chosen.length} selected` : 'Tap lists to select them.'}</Text>
      <View style={styles.row}>
        <Button label="Export" disabled={!chosen.length} onPress={() => setSheet('export')} />
        <Button label="Combine" disabled={!catalog || chosen.length < 2} onPress={() => setSheet('combine')} />
        <Button label="Price changes" disabled={chosen.length !== 1} onPress={() => router.push({ pathname: '/changes', params: { id: chosen[0].id } })} />
        <Button label="Rename" disabled={chosen.length !== 1} onPress={() => setSheet('rename')} />
        <Button label="Edit" disabled={chosen.length !== 1} onPress={edit} />
        <Button label="Delete" disabled={!chosen.length} onPress={remove} />
      </View>
      {sheet === 'rename' && chosen.length === 1 && (
        <NameSheet
          title="Rename list"
          initial={chosen[0].name}
          actions={[
            {
              label: 'Save name',
              run: (name) => {
                lists.change(renameList(lists.get().state, chosen[0].id, name));
                setSheet(undefined);
              },
            },
          ]}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'combine' && (
        <NameSheet
          title={`Combine ${chosen.length} lists`}
          actions={[
            {
              label: 'Combine into a new list',
              run: (name) => {
                lists.change(combineLists(lists.get().state, ids(), name, (uuid) => catalog?.find(uuid)?.printing, new Date(), prices.data));
                setTicked(new Set());
                setSheet(undefined);
              },
            },
          ]}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'export' && (
        <ExportSheet
          name={chosen.length === 1 ? chosen[0].name : `${chosen.length} lists combined`}
          entries={mergeEntries(chosen.map((l) => l.entries), 1)}
          onClose={() => setSheet(undefined)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8 },
  title: { flex: 1, color: colors.text, fontSize: 20, fontWeight: '700' },
  list: { padding: 8, gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.surface },
  ticked: { borderColor: colors.text },
  tick: { color: colors.text, fontSize: 22 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13, paddingHorizontal: 2 },
  empty: { color: colors.text, fontSize: 16, padding: 24, textAlign: 'center' },
  error: { color: colors.error, fontSize: 13, paddingHorizontal: 12 },
});
