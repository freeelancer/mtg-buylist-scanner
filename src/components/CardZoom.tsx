import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { cardImage } from '../catalog/cardImage';
import type { Printing } from '../types';
import { Button } from './Button';
import { colors } from './theme';

interface Props {
  printing: Printing;
  onChoose: () => void;
  onClose: () => void;
}

/** One card filling the screen; tapping it zooms in further to read the small print. */
export function CardZoom({ printing, onChoose, onClose }: Props) {
  const [close, setClose] = useState(false);
  const { width } = useWindowDimensions();
  const cardWidth = (width - 24) * (close ? 2 : 1);
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>
        {printing.setName} #{printing.number}
      </Text>
      <ScrollView style={styles.fill}>
        <ScrollView horizontal>
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={`${printing.name}, ${printing.setName}. Tap to zoom`} onPress={() => setClose((c) => !c)}>
            <Image source={cardImage(printing.scryfallId, 'large')} style={{ width: cardWidth, height: (cardWidth * 88) / 63 }} contentFit="contain" />
          </Pressable>
        </ScrollView>
      </ScrollView>
      <Text style={styles.hint}>{close ? 'Drag to look around. Tap to zoom out.' : 'Tap the card to zoom in.'}</Text>
      <View style={styles.row}>
        <Button label="Back" onPress={onClose} />
        <Button label="This is my card" selected onPress={onChoose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flex: 1 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', paddingVertical: 12 },
  hint: { color: colors.muted, fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 12 },
});
