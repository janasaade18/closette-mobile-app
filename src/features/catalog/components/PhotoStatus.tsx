import { StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

import { photoState, type PhotoState } from '../photoCheck';
import type { CatalogProduct } from '../types';

const TONES: Record<PhotoState['tone'], { backgroundColor: string; color: string }> = {
  good: { backgroundColor: '#E3F4E8', color: '#1B6B3A' },
  bad: { backgroundColor: '#FEE4E2', color: '#B42318' },
  waiting: { backgroundColor: Colors.light.warningBg, color: Colors.light.warningText },
};

/** Whether the product's photo passed the check, and what to do if it didn't. */
export function PhotoStatus({ product, compact = false }: { product: CatalogProduct; compact?: boolean }) {
  const state = photoState(product);
  const tone = TONES[state.tone];
  // An approved photo needs no explanation in a list.
  const showDetail = state.detail && !(compact && state.tone === 'good');
  return (
    <View style={styles.wrap}>
      <View style={[styles.pill, { backgroundColor: tone.backgroundColor }]}>
        <Text style={[styles.label, { color: tone.color }]}>{state.label}</Text>
      </View>
      {showDetail ? <Text style={styles.detail}>{state.detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-start', gap: 4, marginTop: 4 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  label: { fontFamily: Typeface.bodyStrong, fontSize: 12 },
  detail: { fontFamily: Typeface.body, fontSize: 13, lineHeight: 18, color: Colors.light.textSecondary },
});
