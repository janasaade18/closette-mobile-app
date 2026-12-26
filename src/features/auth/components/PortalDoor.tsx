import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Wordmark } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';
import { usePortalLayout } from '@/features/portal/useLayout';

/** The open closet on the left and a form on the right, for portal pages before signing in. */
export function PortalDoor({
  line,
  formWidth = 440,
  children,
}: {
  /** Under the logo, on the picture. */
  line: string;
  formWidth?: number;
  children: ReactNode;
}) {
  const { isWide } = usePortalLayout();
  return (
    <View style={[styles.page, isWide && styles.pageWide]}>
      <View style={[styles.photo, isWide ? { flex: formWidth > 500 ? 0.56 : 1 } : styles.photoNarrow]}>
        <Image
          source={require('@/assets/images/closet/closet.jpg')}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition={{ top: isWide ? '20%' : '38%', left: '50%' }}
        />
        <View style={styles.fade} />
        <View style={[styles.words, isWide && styles.wordsWide]}>
          <Wordmark size={isWide ? 60 : 38} />
          {isWide ? <Text style={styles.line}>{line}</Text> : null}
        </View>
      </View>
      <ScrollView style={styles.side} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[styles.form, { maxWidth: formWidth }]}>{children}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Closet.ivory },
  pageWide: { flexDirection: 'row' },
  photo: { overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: Closet.navy },
  photoNarrow: { height: 190 },
  fade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: 'linear-gradient(180deg, rgba(17, 38, 74, 0) 35%, rgba(17, 38, 74, 0.94) 78%, #11264A 100%)',
  },
  words: { padding: 22, gap: 8 },
  wordsWide: { paddingHorizontal: 56, paddingBottom: 92 },
  line: { ...Type.title, fontSize: 24, color: Closet.ivory },
  side: { flex: 0.9 },
  scroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: PageGutter, paddingVertical: 36 },
  form: { width: '100%', gap: 20 },
});
