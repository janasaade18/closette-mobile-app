import { StyleSheet, Text, View } from 'react-native';

import { portalText, Pill, type Tone } from '@/features/portal/ui';

import { photoState, type PhotoState } from '../photoCheck';
import type { CatalogProduct } from '../types';

const TONES: Record<PhotoState['tone'], Tone> = { good: 'olive', bad: 'rust', waiting: 'brass' };

/** Whether the product's photo passed the check, and what to do if it didn't. */
export function PhotoStatus({ product, compact = false }: { product: CatalogProduct; compact?: boolean }) {
  const state = photoState(product);
  // An approved photo needs no explanation in a list.
  const showDetail = state.detail && !(compact && state.tone === 'good');
  return (
    <View style={styles.wrap}>
      <Pill label={state.label} tone={TONES[state.tone]} />
      {showDetail ? <Text style={portalText.muted}>{state.detail}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexShrink: 1, alignItems: 'flex-start', gap: 5 },
});
