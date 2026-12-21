import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { formatPrice, priceOf } from '../lists/model';
import { distinctArts, type Version, versionsWithArt } from '../recognition/rankPrintings';
import type { BuyPrices, Finish, Printing } from '../types';
import { Button } from './Button';
import { colors, thumbnail } from './theme';

interface Props {
  printings: Printing[];
  selected: { uuid: string; finish: Finish };
  /** Start by asking for the artwork, because the scan could not tell. */
  askArt: boolean;
  prices?: Map<string, BuyPrices>;
  onPick: (version: { uuid: string; finish: Finish }) => void;
  onClose: () => void;
}

/** Lists every version with the scanned card's artwork, or lets the user pick the artwork. */
export function VersionPicker({ printings, selected, askArt, prices, onPick, onClose }: Props) {
  const [artId, setArtId] = useState(askArt ? undefined : printings.find((p) => p.uuid === selected.uuid)?.artId);
  const [filter, setFilter] = useState('');
  const arts = useMemo(() => {
    const wanted = filter.trim().toLowerCase();
    return distinctArts(printings.filter((p) => !wanted || p.setCode.toLowerCase() === wanted || p.setName.toLowerCase().includes(wanted)));
  }, [printings, filter]);
  const versions = useMemo(() => (artId === undefined ? [] : versionsWithArt(printings, artId)), [printings, artId]);

  const pick = ({ printing, finish }: Version) => onPick({ uuid: printing.uuid, finish });
  const pickArt = (id: number) => {
    const options = versionsWithArt(printings, id);
    if (options.length === 1) pick(options[0]);
    else setArtId(id);
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {artId === undefined ? 'Which artwork?' : 'Which version?'}
            </Text>
            <Button label="Close" onPress={onClose} />
          </View>
          {artId === undefined ? (
            <FlatList
              key="arts"
              data={arts}
              numColumns={3}
              keyExtractor={(p) => String(p.artId)}
              keyboardShouldPersistTaps="handled"
              ListHeaderComponent={
                <TextInput
                  style={styles.filter}
                  value={filter}
                  onChangeText={setFilter}
                  placeholder="Filter by set name or code"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Filter by set"
                  autoCorrect={false}
                />
              }
              ListEmptyComponent={<Text style={styles.muted}>No artwork from that set.</Text>}
              renderItem={({ item }) => (
                <Pressable accessibilityRole="button" accessibilityLabel={`${item.setName}, art by ${item.artist}`} style={styles.art} onPress={() => pickArt(item.artId)}>
                  <Image source={thumbnail(item.scryfallId)} style={styles.artImage} contentFit="contain" recyclingKey={item.uuid} />
                  <Text style={styles.muted} numberOfLines={1}>
                    {item.setCode} {item.year}
                  </Text>
                </Pressable>
              )}
            />
          ) : (
            <FlatList
              key="versions"
              data={versions}
              keyExtractor={(v) => `${v.printing.uuid}|${v.finish}`}
              ListFooterComponent={<Button label="My card has different artwork" onPress={() => setArtId(undefined)} />}
              renderItem={({ item }) => {
                const { printing: p, finish } = item;
                const price = prices && priceOf(prices, { uuid: p.uuid, finish });
                const isSelected = p.uuid === selected.uuid && finish === selected.finish;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={[styles.version, isSelected && styles.selected]}
                    onPress={() => pick(item)}
                  >
                    <View style={styles.grow}>
                      <Text style={styles.text}>
                        {p.setName} #{p.number}
                      </Text>
                      <Text style={styles.muted}>{[p.setCode, p.year, finish, p.label].filter(Boolean).join(', ')}</Text>
                    </View>
                    <Text style={styles.text}>{price !== undefined ? formatPrice(price) : prices ? 'Not buying' : ''}</Text>
                  </Pressable>
                );
              }}
            />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  text: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13 },
  grow: { flex: 1 },
  filter: { minHeight: 44, borderRadius: 10, paddingHorizontal: 12, marginBottom: 8, backgroundColor: colors.control, color: colors.text, fontSize: 16 },
  art: { width: '33.33%', padding: 4, alignItems: 'center' },
  artImage: { width: '100%', aspectRatio: 63 / 88 },
  version: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 10, marginBottom: 6, backgroundColor: colors.surface },
  selected: { borderWidth: 2, borderColor: colors.text },
});
