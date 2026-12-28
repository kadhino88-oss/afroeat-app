import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getListingCommerce } from '../services/marketplaceCommerce';

export default function ListingCommerceBand({ status, place, directory = false }) {
  const { t } = useTranslation();
  const state = getListingCommerce(status, place, directory);
  return (
    <View style={[styles.band, state.available ? styles.available : styles.reference]}>
      <Ionicons name={state.available ? 'checkmark-circle-outline' : 'information-circle-outline'} size={17} color="#FFFFFF" accessible={false} />
      <View style={styles.copy}>
        <Text style={styles.title}>{t(state.titleKey)}</Text>
        <Text style={styles.subtitle}>{t(state.actionKey)}</Text>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  band: { minHeight: 56, paddingVertical: 8, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 9 },
  available: { backgroundColor: '#084424' },
  reference: { backgroundColor: '#3A403D' },
  copy: { flex: 1 },
  title: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  subtitle: { color: '#F1F3F1', fontSize: 12, marginTop: 2 },
});
