import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <SQLiteProvider
      databaseName="catalog.db"
      // Always replace the copy on the phone, so an app update also updates the cards.
      assetSource={{ assetId: require('../../assets/catalog/catalog.db'), forceOverwrite: true }}
    >
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="light" />
    </SQLiteProvider>
  );
}
