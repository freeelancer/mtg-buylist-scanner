import { File, Paths } from 'expo-file-system';

const draftOf = (name: string) => new File(Paths.document, `${name}.tmp`);

export async function readSaved(name: string): Promise<string | undefined> {
  const file = new File(Paths.document, name);
  if (file.exists) return file.text();
  // Replacing a file removes the old one first, so an interrupted save leaves only the draft.
  const draft = draftOf(name);
  return draft.exists ? draft.text() : undefined;
}

/** Writes a complete draft first, so there is always one whole copy. */
export async function save(name: string, text: string): Promise<void> {
  const draft = draftOf(name);
  await draft.write(text);
  await draft.move(new File(Paths.document, name), { overwrite: true });
}
