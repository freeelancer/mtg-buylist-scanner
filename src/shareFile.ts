import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const TYPES = {
  csv: { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' },
  json: { mimeType: 'application/json', UTI: 'public.json' },
};

/** Writes a temporary file and opens the phone's share menu for it. */
export async function shareFile(name: string, type: keyof typeof TYPES, text: string, dialogTitle: string): Promise<void> {
  const safe = name.replace(/[^\p{L}\p{N} _-]+/gu, '-').trim() || 'Cards';
  const file = new File(Paths.cache, `${safe}.${type}`);
  await file.write(text);
  await Sharing.shareAsync(file.uri, { ...TYPES[type], dialogTitle });
}
