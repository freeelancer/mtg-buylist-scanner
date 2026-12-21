import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { AppDataProvider } from '../AppData';
import { CATALOG_FILE, catalogIsCopied, finishCatalogCopy } from '../catalog/catalogFile';

const catalogAsset = { assetId: require('../../assets/catalog/catalog.db'), forceOverwrite: !catalogIsCopied() };

export default function RootLayout() {
  return (
    <SQLiteProvider
      databaseName={CATALOG_FILE}
      assetSource={catalogAsset}
      onInit={finishCatalogCopy}
    >
      <AppDataProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </AppDataProvider>
      <StatusBar style="light" />
    </SQLiteProvider>
  );
}
