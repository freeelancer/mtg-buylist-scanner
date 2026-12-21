import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useAppData } from '../AppData';
import { type ExportScope, toCsv, toUploadFiles } from '../lists/exportCsv';
import { type Entry, formatPrice } from '../lists/model';
import { shareFile } from '../shareFile';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { colors } from './theme';

interface Props {
  /** Used for the file name. */
  name: string;
  entries: Entry[];
  onClose: () => void;
}

const NONE = 'There are no cards in that selection.';

/** Writes the chosen cards to a CSV file and opens the phone's share menu. */
export function ExportSheet({ name, entries, onClose }: Props) {
  const { catalog, prices, lists } = useAppData();
  const { minimum, sellAll } = lists.state;
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const priceMap = prices.data?.prices;

  /** Upload files still to be shared, when there are several. */
  const [parts, setParts] = useState<string[]>([]);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setMessage(undefined);
    try {
      await work();
    } catch (e) {
      setMessage(`Export failed: ${e instanceof Error ? e.message : e}`);
    } finally {
      setBusy(false);
    }
  };
  const run = (scope: ExportScope) =>
    attempt(async () => {
      if (!catalog || !priceMap) return;
      const { csv, copies } = toCsv(entries, { scope, minimum, sellAll, prices: priceMap, find: (uuid) => catalog.find(uuid)?.printing });
      if (!copies) return setMessage(NONE);
      await shareFile(name, 'csv', `\ufeff${csv}`, 'Export cards'); // the mark makes Excel read accented names correctly
      onClose();
    });
  const sharePart = (all: string[], i: number) => shareFile(`${name} Card Kingdom${all.length > 1 ? ` ${i + 1} of ${all.length}` : ''}`, 'csv', all[i], 'Card Kingdom file');
  const upload = () =>
    attempt(async () => {
      if (!catalog || !priceMap) return;
      const files = toUploadFiles(entries, { minimum, sellAll, prices: priceMap, find: (uuid) => catalog.find(uuid)?.printing }).map((f) => f.csv);
      if (!files.length) return setMessage(NONE);
      if (files.length > 1) return setParts(files);
      await sharePart(files, 0);
      onClose();
    });
  const disabled = busy || !catalog || !priceMap;

  if (parts.length) {
    return (
      <Sheet title="Card Kingdom upload files" onClose={onClose}>
        <Text style={styles.note}>Card Kingdom takes 500 lines per file, so your cards are split. Share each one.</Text>
        {parts.map((_, i) => (
          <Button key={String(i)} label={`Share file ${i + 1} of ${parts.length}`} disabled={busy} onPress={() => attempt(() => sharePart(parts, i))} />
        ))}
        {message && <Text style={styles.note}>{message}</Text>}
        <Button label="Done" onPress={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Export" onClose={onClose}>
      <Button label="Card Kingdom upload file" selected disabled={disabled} onPress={upload} />
      <Text style={styles.note}>
        Cards in your sell pile that Card Kingdom is buying. Upload it on a computer at cardkingdom.com/static/csvImport and check their matches before sending.
      </Text>
      <Text style={styles.heading}>Spreadsheet (CSV)</Text>
      <Button label={minimum > 0 ? 'All buying, including below minimum' : 'Only cards being bought'} disabled={disabled} onPress={() => run('buying')} />
      {minimum > 0 && <Button label={`Only buying at ${formatPrice(minimum)} or more`} disabled={disabled} onPress={() => run('aboveMinimum')} />}
      <Button label="Everything, including not buying" disabled={disabled} onPress={() => run('all')} />
      <Text style={styles.note}>{message ?? (priceMap ? `Uses prices from ${prices.data?.date}.` : 'Export is available once prices are loaded.')}</Text>
      <Button label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({ note: { color: colors.muted, fontSize: 13 }, heading: { color: colors.text, fontSize: 16, fontWeight: '600', paddingTop: 6 } });
