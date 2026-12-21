import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { colors } from './theme';

interface Props extends Pick<TextInputProps, 'keyboardType' | 'placeholder' | 'accessibilityLabel'> {
  value: string;
  /** Called when typing ends. Text that is not usable can simply be ignored. */
  onCommit: (text: string) => void;
  onEditing: (editing: boolean) => void;
}

/** A small text box that only applies its text once typing is finished. */
export function DraftInput({ value, onCommit, onEditing, ...props }: Props) {
  /** Only set once something is typed, so buttons may change the value meanwhile. */
  const [draft, setDraft] = useState<string>();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    // Android keeps the box focused when the keyboard is closed with the back button.
    const subscription = Keyboard.addListener('keyboardDidHide', () => input.current?.blur());
    return () => subscription.remove();
  }, []);
  return (
    <TextInput
      {...props}
      ref={input}
      style={styles.input}
      placeholderTextColor={colors.muted}
      value={draft ?? value}
      selectTextOnFocus
      returnKeyType="done"
      onFocus={() => onEditing(true)}
      onChangeText={setDraft}
      onBlur={() => {
        if (draft !== undefined && draft !== value) onCommit(draft);
        setDraft(undefined);
        onEditing(false);
      }}
    />
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 44, minWidth: 68, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.control, color: colors.text, fontSize: 16, textAlign: 'center' },
});
