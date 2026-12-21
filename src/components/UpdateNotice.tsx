import { reloadAsync, useUpdates } from 'expo-updates';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppData } from '../AppData';
import { Button } from './Button';
import { colors } from './theme';

/** Offers to restart once a new version of the app was downloaded. Otherwise it starts by itself next time. */
export function UpdateNotice() {
  const { isUpdatePending } = useUpdates();
  const { lists } = useAppData();
  const [error, setError] = useState<string>();
  if (!isUpdatePending) return null;
  return (
    <View style={styles.row}>
      <Text style={styles.text}>{error ?? 'An app update is ready.'}</Text>
      <Button
        label="Restart"
        onPress={() =>
          lists
            .settled() // never restart in the middle of saving cards
            .then(() => reloadAsync())
            .catch(() => setError('Restarting failed. Close and reopen the app to update.'))
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  text: { flex: 1, color: colors.text, fontSize: 14 },
});
