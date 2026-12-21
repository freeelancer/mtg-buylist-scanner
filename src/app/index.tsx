import { useCallback, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, useCameraPermission } from 'react-native-vision-camera';
import { useCatalog } from '../catalog/useCatalog';
import { findTitle, footerLines } from '../recognition/evidence';
import { parseFooter, type Ranking, rankPrintings } from '../recognition/rankPrintings';
import { ScanGuard } from '../recognition/scanGuard';
import { type TextSample, useTextLines } from '../recognition/useTextLines';

interface Reading {
  frame: string;
  lines: string[];
  footer: string[];
  score?: number;
  ranking?: Ranking;
  matchMs: number;
}

const describe = (r: Ranking | undefined) => {
  if (!r?.best) return 'No card recognised';
  const { name, setCode, number, year } = r.best;
  return `${name} - ${setCode} #${number} (${year})`;
};
const certainty = (r: Ranking) => (r.exact ? 'exact printing' : `best guess of ${r.tied.length}${r.artKnown ? ', art known' : ''}`);

/** Camera test: shows what the phone reads and which card it thinks that is. */
export default function CameraTest() {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  const { catalog, error: catalogError } = useCatalog();
  const [reading, setReading] = useState<Reading>();
  const [scans, setScans] = useState<{ id: number; label: string; detail: string }[]>([]);
  const [error, setError] = useState<string>();
  const [torch, setTorch] = useState(false);
  const guard = useMemo(() => new ScanGuard(), []);
  const nextId = useRef(1);

  const onSample = useCallback(
    ({ lines, frame }: TextSample) => {
      if (!catalog) return;
      const start = Date.now();
      const title = findTitle(lines, catalog.index);
      const footer = title ? footerLines(lines, title.line) : [];
      const ranking = title && rankPrintings(catalog.printings(title.nameId), parseFooter(footer), 'nonfoil');
      const matchMs = Date.now() - start;
      setReading({ frame, lines: lines.map((l) => l.text), footer, score: title?.score, ranking, matchMs });
      if (ranking && guard.sample(title?.nameId, ranking.exact, start)) {
        const detail = `${certainty(ranking)}; small print: ${footer.join(' | ') || 'none'}`;
        const id = nextId.current++;
        setScans((s) => [{ id, label: describe(ranking), detail }, ...s]);
      } else if (!ranking) guard.sample(undefined, false, start);
    },
    [catalog, guard],
  );
  const output = useTextLines(onSample, setError);
  const outputs = useMemo(() => [output], [output]);
  const onCameraError = useCallback((e: Error) => setError(e.message), []);

  const share = () =>
    Share.share({
      message: [
        `Frame ${reading?.frame}, match ${reading?.matchMs} ms, names loaded in ${catalog?.loadMs} ms`,
        error && `Error: ${error}`,
        ...scans.map((s) => `${s.label}\n  ${s.detail}`),
        'Last text read:',
        ...(reading?.lines ?? []),
      ]
        .filter(Boolean)
        .join('\n'),
    }).catch((e) => setError(String(e)));

  if (!hasPermission) {
    return (
      <SafeAreaView style={[styles.screen, styles.center]}>
        <Text style={styles.text}>The camera is needed to read your cards.</Text>
        <Button
          label={canRequestPermission ? 'Allow camera' : 'Open settings'}
          onPress={() => (canRequestPermission ? requestPermission() : Linking.openSettings()).catch((e) => setError(String(e)))}
        />
      </SafeAreaView>
    );
  }

  const problem = error ?? catalogError ?? (device ? undefined : 'No back camera found.');
  const ranking = reading?.ranking;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.camera}>
        {device && (
          <Camera
            style={StyleSheet.absoluteFill}
            device={device}
            isActive
            outputs={outputs}
            torchMode={torch ? 'on' : 'off'}
            enableNativeTapToFocusGesture
            onError={onCameraError}
          />
        )}
      </View>
      <View style={styles.row}>
        <Button label={torch ? 'Light off' : 'Light on'} onPress={() => setTorch((t) => !t)} />
        <Button label="Clear" onPress={() => { setScans([]); setError(undefined); }} />
        <Button label="Share results" onPress={share} />
      </View>
      <ScrollView style={styles.panel}>
        {problem && <Text style={styles.error}>{problem}</Text>}
        <Text style={styles.title}>{catalog ? describe(ranking) : 'Loading card names...'}</Text>
        {ranking && (
          <Text style={ranking.exact ? styles.good : styles.warn}>
            {certainty(ranking)}, title match {Math.round((reading?.score ?? 0) * 100)}%
          </Text>
        )}
        <Text style={styles.small}>
          {reading ? `${reading.frame}, match ${reading.matchMs} ms` : 'Waiting for text'}
          {catalog ? `, names loaded in ${catalog.loadMs} ms` : ''}
        </Text>
        <Text style={styles.heading}>Scanned ({scans.length})</Text>
        {scans.map((s) => (
          <Text key={s.id} style={styles.text}>
            {s.label} <Text style={styles.small}>{s.detail}</Text>
          </Text>
        ))}
        <Text style={styles.heading}>Text read</Text>
        <Text style={styles.small}>{reading?.lines.join('\n')}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.button} onPress={onPress}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  camera: { flex: 3, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: 8, padding: 8 },
  button: { backgroundColor: '#333', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12 },
  panel: { flex: 2, paddingHorizontal: 12 },
  title: { color: '#fff', fontSize: 18, fontWeight: '600' },
  heading: { color: '#fff', fontWeight: '600', marginTop: 12 },
  text: { color: '#eee', fontSize: 15 },
  small: { color: '#aaa', fontSize: 12 },
  good: { color: '#5fd38a' },
  warn: { color: '#f0b84a' },
  error: { color: '#ff7b72' },
});
