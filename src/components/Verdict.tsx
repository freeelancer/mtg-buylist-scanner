import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Bucket } from '../lists/model';
import { BUCKET_COLOR, colors } from './theme';

const PILE: Record<Bucket, string> = { above: 'SELL', below: 'BELOW MIN', notBuying: 'KEEP' };
const SHOWN_MS = 1500;

/** Names the pile for the card just scanned, large enough to read at a glance. Give every scan its own `key`. */
export function Verdict({ bucket, uncertain }: { bucket: Bucket; uncertain: boolean }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!shown) return null;
  const color = BUCKET_COLOR[bucket];
  return (
    <View style={[styles.frame, { borderColor: color }]}>
      <View style={[styles.label, { backgroundColor: color }]}>
        <Text style={styles.pile} numberOfLines={1} adjustsFontSizeToFit>
          {PILE[bucket]}
        </Text>
        {uncertain && <Text style={styles.note}>Check version</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...StyleSheet.absoluteFill, pointerEvents: 'none', borderWidth: 10, justifyContent: 'flex-end' },
  label: { alignItems: 'center', paddingVertical: 6, paddingHorizontal: 12 },
  pile: { color: colors.background, fontSize: 48, fontWeight: '900' },
  note: { color: colors.background, fontSize: 16, fontWeight: '700' },
});
