import { Pressable, StyleSheet, Text } from 'react-native';
import { colors } from './theme';

interface Props {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function Button({ label, onPress, selected, disabled, accessibilityLabel }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, selected && styles.selected, (pressed || disabled) && styles.faded]}
    >
      <Text style={[styles.label, selected && styles.selectedLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 10, backgroundColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: colors.text },
  faded: { opacity: 0.5 },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  selectedLabel: { color: colors.background },
});
