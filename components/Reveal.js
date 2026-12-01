import React from 'react';
import { View } from 'react-native';

// Mobile natif : pas d'animation d'apparition (voir Reveal.web.js).
export default function Reveal({ children, style }) {
  return <View style={style}>{children}</View>;
}
