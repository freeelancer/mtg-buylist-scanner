import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { defaultName } from '../lists/savedLists';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { colors } from './theme';

interface Props {
  title: string;
  /** Name to start with; a name with today's date when left out. */
  initial?: string;
  actions: { label: string; run: (name: string) => void }[];
  onClose: () => void;
}

/** Asks for a list name, then offers one or more ways to continue. */
export function NameSheet({ title, initial, actions, onClose }: Props) {
  const [name, setName] = useState(() => initial ?? defaultName(new Date()));
  return (
    <Sheet title={title} onClose={onClose}>
      <TextInput style={styles.input} value={name} onChangeText={setName} selectTextOnFocus maxLength={60} accessibilityLabel="List name" />
      {actions.map((a, i) => (
        <Button key={a.label} label={a.label} selected={i === 0} onPress={() => a.run(name)} />
      ))}
      <Button label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 48, borderRadius: 10, paddingHorizontal: 12, backgroundColor: colors.control, color: colors.text, fontSize: 16 },
});
