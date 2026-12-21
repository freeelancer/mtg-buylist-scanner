import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useAppData } from '../AppData';
import { type ExportScope, toCsv } from '../lists/exportCsv';
import { type Entry, formatPrice } from '../lists/model';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { SortPicker } from './SortPicker';
import { colors } from './theme';

interface Props {
  /** Used for the file name. */
  name: string;
  entries: Entry[];
  onClose: () => void;
}

const fileName = (name: string) => `${name.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim() || 'Cards'}.csv`;

/** Writes the chosen cards to a CSV file and opens the phone's share menu. */
export function ExportSheet({ name, entries, onClose }: Props) {
  const { catalog, prices, lists } = useAppData();
  const { sort, minimum } = lists.state;
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const priceMap = prices.data?.prices;

  const run = async (scope: ExportScope) => {
    if (!catalog || !priceMap) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const { csv, copies } = toCsv(entries, { scope, sort, minimum, prices: priceMap, find: (uuid) => catalog.find(uuid)?.printing });
      if (!copies) {
        setMessage('There are no cards in that selection.');
        return;
      }
      const file = new File(Paths.cache, fileName(name));
      await file.write(`\ufeff${csv}`); // the mark makes Excel read accented names correctly
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Export cards' });
      onClose();
    } catch (e) {
      setMessage(`Export failed: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };
  const disabled = busy || !catalog || !priceMap;

  return (
    <Sheet title="Export as spreadsheet (CSV)" onClose={onClose}>
      <SortPicker value={sort} onChange={(order) => lists.configure({ sort: order })} />
      <Button label={minimum > 0 ? 'All buying, including below minimum' : 'Only cards being bought'} disabled={disabled} onPress={() => run('buying')} />
      {minimum > 0 && <Button label={`Only buying at ${formatPrice(minimum)} or more`} disabled={disabled} onPress={() => run('aboveMinimum')} />}
      <Button label="Everything, including not buying" disabled={disabled} onPress={() => run('all')} />
      <Text style={styles.note}>{message ?? (priceMap ? `Uses prices from ${prices.data?.date}.` : 'Export is available once prices are loaded.')}</Text>
      <Button label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({ note: { color: colors.muted, fontSize: 13 } });
