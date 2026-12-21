import { Directory, File, Paths } from 'expo-file-system';
import version from '../../assets/catalog/version.json';

/**
 * The card database on this phone. Its name changes with the bundled catalogue, so an app
 * update brings its own copy while cards downloaded since then survive normal restarts.
 */
export const CATALOG_FILE = version.file;

const folder = () => new Directory(Paths.document, 'SQLite');
const marker = () => new File(folder(), `${CATALOG_FILE}.ready`);

/** False until a copy was finished; an interrupted copy has to be made again. */
export const catalogIsCopied = () => marker().exists;

/** Notes that the copy is complete and removes the ones it replaces. */
export async function finishCatalogCopy(): Promise<void> {
  if (!marker().exists) marker().create();
  for (const item of folder().list()) {
    if (item instanceof File && item.name.startsWith('catalog') && !item.name.startsWith(CATALOG_FILE)) {
      try {
        item.delete();
      } catch {} // only wastes space; tried again next time
    }
  }
}
