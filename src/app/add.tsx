import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { CardEntry } from '../components/CardEntry';
import { colors } from '../components/theme';
import { VersionPicker } from '../components/VersionPicker';
import { cardImage } from '../catalog/cardImage';
import { addScan, setPile, setQuantity } from '../lists/model';

const MAX_RESULTS = 40;
const ignore = () => {};

/** Adds a card by typing its name, for cards the camera cannot read. */
export default function AddScreen() {
  const { catalog, prices, lists } = useAppData();
  const { state, ready } = lists;
  const [typed, setTyped] = useState('');
  const [nameId, setNameId] = useState<number>();
  const [addedId, setAddedId] = useState<number>();
  const priceMap = prices.data?.prices;
  const results = useMemo(
    () =>
      (catalog?.index.search(typed, MAX_RESULTS) ?? []).flatMap((id) => {
        const versions = catalog?.printings(id) ?? [];
        return versions.length ? [{ id, versions }] : [];
      }),
    [catalog, typed],
  );
  const entry = state.entries.find((e) => e.id === addedId);
  const printing = entry && catalog?.find(entry.uuid)?.printing;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.row}>
          <Button label="Back" onPress={() => router.back()} />
          <TextInput
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            autoFocus
            autoCorrect={false}
            placeholder="Card name"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Card name"
            returnKeyType="search"
          />
          {typed !== '' && <Button label="Clear" onPress={() => setTyped('')} />}
        </View>
        <FlatList
          data={results}
          keyExtractor={(r) => String(r.id)}
          keyboardShouldPersistTaps="handled"
          style={styles.fill}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>{!catalog || !ready ? 'Loading cards...' : typed.trim().length < 2 ? 'Type part of a card name.' : 'No card with that name.'}</Text>
          }
          renderItem={({ item: { id, versions } }) => (
            <Pressable accessibilityRole="button" disabled={!ready} style={styles.result} onPress={() => setNameId(id)}>
              <Image source={cardImage(versions[0].scryfallId, 'small')} style={styles.image} contentFit="contain" recyclingKey={versions[0].uuid} />
              <View style={styles.fill}>
                <Text style={styles.name}>{versions[0].name}</Text>
                <Text style={styles.muted}>{versions.length === 1 ? versions[0].setName : `${versions.length} versions`}</Text>
              </View>
            </Pressable>
          )}
        />
        {lists.error && <Text style={styles.error}>{lists.error}</Text>}
        {entry && printing && (
          <View style={styles.added}>
            <Text style={styles.muted}>Added to your cards:</Text>
            <CardEntry
              entry={entry}
              printing={printing}
              prices={priceMap}
              rules={state}
              onQuantity={(quantity) => lists.change(setQuantity(lists.get().state, entry.id, quantity))}
              onPile={(pile) => lists.change(setPile(lists.get().state, entry.id, pile))}
              onEditing={ignore}
            />
          </View>
        )}
      </KeyboardAvoidingView>
      {catalog && nameId !== undefined && (
        <VersionPicker
          printings={catalog.printings(nameId)}
          foilFirst={state.foilDefault}
          prices={priceMap}
          onPick={(version) => {
            const added = addScan(lists.get().state, { ...version, uncertain: false, artUnknown: false });
            lists.change(added.state);
            setAddedId(added.entryId);
            setNameId(undefined);
          }}
          onClose={() => setNameId(undefined)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  input: { flex: 1, minHeight: 48, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.control, color: colors.text, fontSize: 16 },
  list: { padding: 8, gap: 8 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 12, backgroundColor: colors.surface },
  image: { width: 46, aspectRatio: 63 / 88, borderRadius: 3 },
  added: { padding: 12, gap: 8, backgroundColor: colors.surface },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  empty: { color: colors.text, fontSize: 16, padding: 24, textAlign: 'center' },
  error: { color: colors.error, fontSize: 13, paddingHorizontal: 12 },
});
