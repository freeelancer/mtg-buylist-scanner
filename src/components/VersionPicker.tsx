import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { cardImage } from '../catalog/cardImage';
import { formatPrice, priceOf } from '../lists/model';
import { currentFirst, type Version, versionsWithArt } from '../recognition/rankPrintings';
import type { BuyPrices, Finish, Printing } from '../types';
import { Button } from './Button';
import { CardZoom } from './CardZoom';
import { colors } from './theme';

interface Props {
  printings: Printing[];
  /** The card being changed; without it, one new copy is being added. */
  selected?: { uuid: string; finish: Finish; quantity: number };
  /** Start with the foil versions when adding a card. */
  foilFirst?: boolean;
  prices?: Map<string, BuyPrices>;
  onPick: (version: { uuid: string; finish: Finish }, count: number) => void;
  onClose: () => void;
}

/** Every version with the scanned card's artwork (or every artwork when adding a card), as pictures; foil and non-foil apart. */
export function VersionPicker({ printings, selected, foilFirst = false, prices, onPick, onClose }: Props) {
  const [foil, setFoil] = useState(selected ? selected.finish !== 'nonfoil' : foilFirst);
  const [count, setCount] = useState(selected?.quantity ?? 1);
  const [everyArt, setEveryArt] = useState(false);
  const [zoomed, setZoomed] = useState<Version>();
  const { regular, shiny } = useMemo(() => {
    const artId = printings.find((p) => p.uuid === selected?.uuid)?.artId;
    const unordered =
      everyArt || artId === undefined
        ? printings.flatMap((printing) => printing.finishes.map((finish) => ({ printing, finish })))
        : versionsWithArt(printings, artId);
    const all = selected ? currentFirst(unordered, selected) : unordered;
    return { regular: all.filter((v) => v.finish === 'nonfoil'), shiny: all.filter((v) => v.finish !== 'nonfoil') };
  }, [printings, selected, everyArt]);
  const versions = foil ? shiny : regular;
  const pick = ({ printing, finish }: Version) => onPick({ uuid: printing.uuid, finish }, count);

  return (
    <Modal animationType="slide" onRequestClose={() => (zoomed ? setZoomed(undefined) : onClose())}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          {zoomed && <CardZoom printing={zoomed.printing} onChoose={() => pick(zoomed)} onClose={() => setZoomed(undefined)} />}
          {/* Hidden rather than removed while zoomed, so the list keeps its place. */}
          <View style={zoomed ? styles.hidden : styles.fill}>
            <View style={styles.header}>
              <Text style={styles.title} accessibilityRole="header">
                Which version?
              </Text>
              <Button label="Close" onPress={onClose} />
            </View>
            <View style={styles.toggle}>
              <Button label={`Non-foil (${regular.length})`} selected={!foil} onPress={() => setFoil(false)} />
              <Button label={`Foil (${shiny.length})`} selected={foil} onPress={() => setFoil(true)} />
            </View>
            {selected && selected.quantity > 1 && (
              <View style={styles.copies}>
                <Text style={styles.copiesText}>
                  Change {count} of {selected.quantity} copies
                </Text>
                <Button label="-" accessibilityLabel="Change one copy fewer" disabled={count <= 1} onPress={() => setCount((c) => c - 1)} />
                <Button label="+" accessibilityLabel="Change one copy more" disabled={count >= selected.quantity} onPress={() => setCount((c) => c + 1)} />
                <Button label="All" selected={count === selected.quantity} onPress={() => setCount(selected.quantity)} />
              </View>
            )}
            <FlatList
              key={foil ? 'foil' : 'nonfoil'}
              data={versions}
              keyExtractor={(v) => `${v.printing.uuid}|${v.finish}`}
              initialNumToRender={6}
              windowSize={5}
              ListEmptyComponent={<Text style={styles.empty}>This card has no {foil ? 'foil' : 'non-foil'} version{everyArt || !selected ? '' : ' with this artwork'}.</Text>}
              ListFooterComponent={
                selected && (
                  <View style={styles.footer}>
                    <Button
                      label={everyArt ? 'Show only the scanned artwork' : 'Not my card? Show every version'}
                      onPress={() => setEveryArt((e) => !e)}
                    />
                  </View>
                )
              }
              renderItem={({ item }) => {
                const { printing: p, finish } = item;
                const price = prices && priceOf(prices, { uuid: p.uuid, finish });
                const isSelected = p.uuid === selected?.uuid && finish === selected.finish;
                return (
                  <View style={[styles.version, isSelected && styles.selected]}>
                    <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Enlarge ${p.setName} ${p.number}`} onPress={() => setZoomed(item)}>
                      <Image source={cardImage(p.scryfallId, 'normal')} style={styles.image} contentFit="contain" recyclingKey={p.uuid} />
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: isSelected }} style={styles.details} onPress={() => pick(item)}>
                      <Text style={styles.name}>{p.setName}</Text>
                      <Text style={styles.text}>
                        {p.setCode} #{p.number}, {p.year}
                      </Text>
                      <Text style={styles.muted}>{[finish === 'etched' ? 'etched foil' : '', p.label].filter(Boolean).join(', ')}</Text>
                      <Text style={styles.name}>{price !== undefined ? formatPrice(price) : prices ? 'Not buying' : ''}</Text>
                      <Text style={styles.muted}>{isSelected ? 'Current version' : selected ? 'Tap here to choose' : 'Tap here to add'}</Text>
                    </Pressable>
                  </View>
                );
              }}
            />
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 12 },
  fill: { flex: 1 },
  hidden: { display: 'none' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  toggle: { flexDirection: 'row', gap: 8, paddingBottom: 8 },
  copies: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
  copiesText: { flex: 1, color: colors.text, fontSize: 15 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  text: { color: colors.text, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 13 },
  empty: { color: colors.text, fontSize: 15, padding: 24, textAlign: 'center' },
  footer: { paddingVertical: 12 },
  version: { flexDirection: 'row', gap: 12, padding: 8, borderRadius: 12, marginBottom: 8, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.surface },
  selected: { borderColor: colors.text },
  image: { width: 140, aspectRatio: 63 / 88, borderRadius: 7 },
  details: { flex: 1, justifyContent: 'center', gap: 4 },
});
