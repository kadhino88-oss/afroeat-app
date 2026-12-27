import React, { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';

// Affiche UNIQUEMENT la photo propre au commerce ou au plat.
// Sans photo : fond neutre et icône, jamais une photo d'illustration trompeuse.
export default function OwnImage({ uri, source, style, icon = 'restaurant-outline', iconSize = 28 }) {
  const cleanUri = typeof uri === 'string' ? uri.trim() : '';
  const selected = source === undefined ? (cleanUri ? { uri: cleanUri } : null) : source;
  const key = typeof selected === 'number' ? String(selected) : String(selected?.uri || 'none');
  return <OwnImageContent key={key} source={selected} style={style} icon={icon} iconSize={iconSize} />;
}
function OwnImageContent({ source, style, icon, iconSize }) {
  const [failed, setFailed] = useState(false);
  if (source && !failed) {
    return (
      <Image
        source={source}
        style={style}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={Platform.OS === 'web' ? 0 : 160}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View style={[style, styles.placeholder]}>
      <Ionicons name={icon} size={iconSize} color="#48604D" />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2ECE0',
  },
});
