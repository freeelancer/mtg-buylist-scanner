import { File, Paths } from 'expo-file-system';

export async function readSaved(name: string): Promise<string | undefined> {
  const file = new File(Paths.document, name);
  return file.exists ? file.text() : undefined;
}

/** Writes a side file first, so a crash midway never damages the saved copy. */
export async function save(name: string, text: string): Promise<void> {
  const draft = new File(Paths.document, `${name}.tmp`);
  await draft.write(text);
  await draft.move(new File(Paths.document, name), { overwrite: true });
}
