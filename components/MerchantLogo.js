import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { merchantInitials, normalizeMerchantLogo } from '../services/merchantBrand';

function LogoImage({ uri, inset, name, size }) {
  const [failed, setFailed] = useState(false);

  if (!uri || failed) {
    return (
      <Text maxFontSizeMultiplier={1.25} style={[styles.initials, { fontSize: size * 0.36 }]}>
        {merchantInitials(name)}
      </Text>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={{ width: size - inset, height: size - inset }}
      contentFit="contain"
      cachePolicy="memory-disk"
      onError={() => setFailed(true)}
    />
  );
}

// The adjacent visible restaurant name already labels this decorative badge.
export default function MerchantLogo({ uri, name, size = 48, testID }) {
  const safeUri = normalizeMerchantLogo(uri);
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.mark, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <LogoImage key={safeUri} uri={safeUri} name={name} size={size} inset={size >= 48 ? 8 : 4} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    overflow: 'hidden',
    backgroundColor: '#F4F6F4',
    borderColor: '#DAE5DD',
    borderWidth: 1,
  },
  initials: {
    color: '#254735',
    fontWeight: '800',
  },
});
