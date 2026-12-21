import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { useAppData } from '../AppData';
import { Button } from '../components/Button';
import { CardEntry } from '../components/CardEntry';
import { DraftInput } from '../components/DraftInput';
import { BUCKET_COLOR, colors } from '../components/theme';
import { UpdateNotice } from '../components/UpdateNotice';
import { useScanSounds } from '../components/useScanSounds';
import { Verdict } from '../components/Verdict';
import { VersionPicker } from '../components/VersionPicker';
import { addScan, type Bucket, bucketOf, formatPrice, type Pile, parseMinimum, pileOf, priceOf, setPile, setQuantity, setVersion, summarize } from '../lists/model';
import { findTitle, footerLines } from '../recognition/evidence';
import { identifyArt } from '../recognition/identifyArt';
import { parseFooter, type Ranking, rankPrintings, resolveFinish } from '../recognition/rankPrintings';
import { ScanGuard } from '../recognition/scanGuard';
import { type TextSample, useTextLines } from '../recognition/useTextLines';
import type { Finish } from '../types';

/** The scan shown in the panel. */
interface Scan {
  entryId: number;
  /** The printing the scanner saw, before any correction. Unknown for a card from an earlier session. */
  detectedUuid?: string;
}

export default function ScanScreen() {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const [error, setError] = useState<string>();
  if (hasPermission) return <Scanner />;
  return (
    <SafeAreaView style={[styles.screen, styles.center]}>
      <Text style={styles.text}>The camera is needed to read your cards.</Text>
      <Button
        label={canRequestPermission ? 'Allow camera' : 'Open settings'}
        onPress={() => (canRequestPermission ? requestPermission() : Linking.openSettings()).catch((e) => setError(String(e)))}
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </SafeAreaView>
  );
}

function Scanner() {
  const device = useCameraDevice('back');
  const { catalog, catalogError, cards: cardList, prices, lists } = useAppData();
  const { state, ready, get, change } = lists;
  const focused = useIsFocused();
  const [scan, setScan] = useState<Scan>();
  const [picking, setPicking] = useState<Scan>();
  /** The pile named for the newest scan. */
  const [verdict, setVerdict] = useState<{ scan: number; bucket: Bucket; pile: Pile; uncertain: boolean }>();
  const playSound = useScanSounds();
  const priceMap = prices.data?.prices;
  const [checking, setChecking] = useState(0);
  const [torch, setTorch] = useState(false);
  const [cameraError, setCameraError] = useState<string>();
  const guard = useMemo(() => new ScanGuard(), []);
  /** While choosing a version or typing, cards in view are not counted. */
  const typing = useRef(false);
  const paused = useRef(false);
  /** Set while another screen is open, so a card still in view is not counted again. */
  const away = useRef(false);
  useEffect(() => {
    if (!focused) away.current = true;
  }, [focused]);

  const onSample = useCallback(
    ({ lines, photo, scale }: TextSample) => {
      if (!catalog || !ready) return;
      const now = Date.now();
      if (paused.current || typing.current) {
        guard.touch(now);
        return;
      }
      if (away.current) {
        away.current = false;
        guard.touch(now);
      }
      setCameraError(undefined);
      const title = findTitle(lines, catalog.index);
      if (!title) {
        guard.sample(undefined, false, now);
        return;
      }
      const cards = get().state;
      const wanted: Finish = cards.foilDefault ? 'foil' : 'nonfoil';
      const printings = catalog.printings(title.nameId);
      const footer = parseFooter(footerLines(lines, title.line));
      const first = rankPrintings(printings, footer, wanted);
      if (!guard.sample(first.best && title.nameId, first.exact, now)) return;

      const add = ({ best, exact }: Ranking, artKnown: boolean) => {
        if (!best) return;
        const state = get().state;
        // A clearly read printing always wins; earlier fixes only help with unclear ones.
        const corrected = exact ? undefined : catalog.find(state.corrections[best.uuid] ?? '')?.printing;
        const printing = corrected ?? best;
        const uncertain = !exact && !corrected;
        // An unclear copy is assumed to match a card already scanned in the same finish.
        const couldBe = new Set(printings.filter((p) => !artKnown || p.artId === printing.artId).map((p) => p.uuid));
        const finish = resolveFinish(printing, wanted);
        const added = addScan(state, { uuid: printing.uuid, finish, uncertain, artUnknown: uncertain && !artKnown }, couldBe);
        change(added.state);
        setScan({ entryId: added.entryId, detectedUuid: best.uuid });
        const [entry] = added.state.entries; // an unclear copy may have joined another version
        const price = priceMap && priceOf(priceMap, entry);
        const bucket = priceMap && bucketOf(price, added.state.minimum);
        const pile = pileOf(entry, price, added.state);
        setVerdict((last) => bucket && { scan: (last?.scan ?? 0) + 1, bucket, pile, uncertain: entry.uncertain });
        if (bucket && added.state.sounds) playSound(bucket);
        const { Success, Warning } = Haptics.NotificationFeedbackType;
        Haptics.notificationAsync(exact ? Success : Warning).catch(() => {});
      };
      if (first.artKnown || !photo) {
        add(first, first.artKnown);
        return;
      }
      // The small print left several artworks open, so compare the picture itself.
      setChecking((n) => n + 1);
      identifyArt(photo, scale, title.line, lines, first.tied)
        .catch(() => undefined)
        .then((art) => {
          const same = art && printings.filter((p) => p.artId === art.artId);
          add(same ? rankPrintings(same, footer, wanted) : first, art?.clear ?? false);
        })
        .finally(() => setChecking((n) => n - 1));
    },
    [catalog, ready, get, change, guard, priceMap, playSound],
  );
  const output = useTextLines(onSample, setCameraError);
  const outputs = useMemo(() => [output], [output]);
  const onCameraError = useCallback((e: Error) => setCameraError(e.message), []);
  const onEditing = useCallback((editing: boolean) => {
    typing.current = editing;
  }, []);

  // Without a scan yet, show the newest saved card.
  const shown: Scan | undefined = scan ?? (state.entries[0] && { entryId: state.entries[0].id });
  const entry = shown && state.entries.find((e) => e.id === shown.entryId);
  const printing = entry && catalog?.find(entry.uuid)?.printing;
  const pickingEntry = picking && state.entries.find((e) => e.id === picking.entryId);
  const pickingName = pickingEntry && catalog?.find(pickingEntry.uuid)?.nameId;
  const total = state.entries.reduce((sum, e) => sum + e.quantity, 0);
  const summary = useMemo(() => priceMap && summarize(state, priceMap), [state, priceMap]);

  const setPicker = (target: Scan | undefined) => {
    paused.current = target !== undefined;
    setPicking(target);
  };
  const pickVersion = (version: { uuid: string; finish: Finish }, count: number) => {
    if (!picking) return;
    const result = setVersion(get().state, picking.entryId, version, { count, detectedUuid: picking.detectedUuid });
    change(result.state);
    setScan({ ...picking, entryId: result.entryId });
    setPicker(undefined);
  };

  const problem = cameraError ?? catalogError ?? lists.error ?? (device ? undefined : 'No back camera found.');
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        <View style={styles.controls}>
          <Button label="Sell all" selected={state.sellAll} disabled={!ready} onPress={() => lists.configure({ sellAll: !state.sellAll })} />
          <Text style={styles.text}>Min $</Text>
          <DraftInput
            value={state.minimum ? (state.minimum / 100).toFixed(2) : ''}
            placeholder="none"
            keyboardType="decimal-pad"
            accessibilityLabel="Minimum buy price in dollars"
            onEditing={onEditing}
            onCommit={(text) => {
              const minimum = parseMinimum(text);
              if (ready && minimum !== undefined) lists.configure({ minimum });
            }}
          />
          <Button label="Foil" selected={state.foilDefault} disabled={!ready} onPress={() => lists.configure({ foilDefault: !state.foilDefault })} />
          <Button label="Sound" selected={state.sounds} disabled={!ready} onPress={() => lists.configure({ sounds: !state.sounds })} />
          <Button label="Light" selected={torch} onPress={() => setTorch((t) => !t)} />
        </View>

        <View style={styles.camera}>
          {device && (
            <Camera
              style={StyleSheet.absoluteFill}
              device={device}
              isActive={focused}
              outputs={outputs}
              torchMode={torch ? 'on' : 'off'}
              enableNativeTapToFocusGesture
              onError={onCameraError}
            />
          )}
          {verdict && <Verdict key={verdict.scan} bucket={verdict.bucket} pile={verdict.pile} uncertain={verdict.uncertain} />}
        </View>

        {summary && (
          <View style={styles.counts}>
            <Text style={[styles.count, { color: BUCKET_COLOR.above }]}>
              Buying {summary.counts.above} ({formatPrice(summary.value)})
            </Text>
            {state.minimum > 0 && <Text style={[styles.count, { color: BUCKET_COLOR.below }]}>Below {summary.counts.below}</Text>}
            <Text style={[styles.count, { color: BUCKET_COLOR.notBuying }]}>Not buying {summary.counts.notBuying}</Text>
          </View>
        )}

        <View style={styles.panel}>
          <UpdateNotice />
          {problem && <Text style={styles.error}>{problem}</Text>}
          {checking > 0 && entry && <Text style={styles.muted}>Checking the artwork of the next card...</Text>}
          {shown && entry && printing ? (
            <CardEntry
              entry={entry}
              printing={printing}
              prices={priceMap}
              rules={state}
              onQuantity={(quantity) => change(setQuantity(get().state, entry.id, quantity))}
              onPile={(pile) => change(setPile(get().state, entry.id, pile))}
              onEditing={onEditing}
              onVersion={() => setPicker(shown)}
            />
          ) : (
            <Text style={styles.hint}>{checking > 0 ? 'Checking the artwork...' : catalog && ready ? 'Hold a card steady in front of the camera.' : 'Loading cards...'}</Text>
          )}
          {cardList.update && <Text style={styles.muted}>{cardList.update}</Text>}
          <View style={styles.footer}>
            <Text style={[styles.muted, styles.fill]}>
              {prices.progress !== undefined
                ? `Downloading prices ${Math.round(prices.progress * 100)}%`
                : prices.error
                  ? `${prices.data ? `Prices from ${prices.data.date}. ` : ''}Update failed: ${prices.error}`
                  : prices.data
                    ? `Card Kingdom prices from ${prices.data.date}`
                    : 'Checking prices...'}
            </Text>
            {prices.error && <Button label="Retry" onPress={prices.refresh} />}
            <Button label="Add" accessibilityLabel="Add a card by name" disabled={!ready} onPress={() => router.push('/add')} />
            <Button label={`Lists (${total})`} disabled={!ready} onPress={() => router.push('/lists')} />
            <Button label="Undo" disabled={!lists.canUndo} onPress={lists.undo} />
          </View>
        </View>
      </KeyboardAvoidingView>

      {picking && pickingEntry && catalog && pickingName !== undefined && (
        <VersionPicker
          printings={catalog.printings(pickingName)}
          selected={pickingEntry}
          prices={priceMap}
          onPick={pickVersion}
          onClose={() => setPicker(undefined)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  controls: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8 },
  camera: { flex: 1, overflow: 'hidden' },
  counts: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface },
  count: { fontSize: 14, fontWeight: '600' },
  panel: { padding: 12, gap: 8 },
  hint: { color: colors.text, fontSize: 16, paddingVertical: 24, textAlign: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  text: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 12 },
  error: { color: colors.error, fontSize: 13 },
});
