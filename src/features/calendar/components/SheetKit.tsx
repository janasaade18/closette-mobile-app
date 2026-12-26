import { createContext, type ReactNode, useContext } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, SheetHandle, SheetHeading, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { pieceSlotLabel } from '@/features/daily/types';
import { upperFirst } from '@/lib/text';

import type { ShownPiece } from '../outfits';

/** What the parts below are lying on. Outside a sheet that is the navy screen. */
type Tone = 'navy' | 'ivory';
const SheetTone = createContext<Tone>('navy');
export const useSheetTone = () => useContext(SheetTone);

export function OutfitSheet({
  title,
  subtitle,
  onClose,
  onBack,
  tone = 'ivory',
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Shows a back arrow instead of a close button. */
  onBack?: () => void;
  /** `navy` looks like a page of its own instead of an ivory sheet. */
  tone?: Tone;
  /** An extra button in the top bar of a navy sheet. */
  right?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const navy = tone === 'navy';
  const leave = onBack ?? onClose;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={leave}>
      <SheetTone.Provider value={tone}>
        <KeyboardAvoidingView
          style={[
            navy ? styles.navySheet : styles.sheet,
            { paddingTop: Platform.OS === 'ios' ? 0 : insets.top },
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {navy ? (
            <TopBar title={title} onBack={leave} close={!onBack} right={right} style={styles.navyBar} />
          ) : (
            <View style={styles.toolbar}>
              <SheetHandle />
              <SheetHeading title={title} subtitle={subtitle} onClose={leave} back={Boolean(onBack)} />
            </View>
          )}
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SheetTone.Provider>
    </Modal>
  );
}

export function SheetButton({
  label,
  onPress,
  kind = 'secondary',
  disabled,
  busy,
  half,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  /** Two of these sit side by side in a ButtonRow. */
  half?: boolean;
}) {
  const navy = useSheetTone() === 'navy';
  if (kind === 'danger' && !half) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
        disabled={disabled || busy}
        onPress={onPress}
        style={[styles.textButton, (disabled || busy) && styles.dimmed]}>
        <Text style={[Type.label, { color: navy ? Closet.rust : Closet.rustInk }]}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <ClosetButton
      label={label}
      kind={
        kind === 'primary' ? (navy ? 'brass' : 'navy') : kind === 'danger' ? 'danger' : navy ? 'line' : 'quiet'
      }
      disabled={disabled}
      busy={busy}
      onPress={onPress}
      style={half ? styles.half : undefined}
    />
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function SheetNote({ title, body }: { title?: string; body: string }) {
  const navy = useSheetTone() === 'navy';
  return (
    <View style={[styles.note, navy && styles.noteNavy]}>
      {title ? <Text style={[styles.noteTitle, navy && styles.onNavy]}>{title}</Text> : null}
      <Text style={[styles.noteBody, navy && styles.mutedOnNavy]}>{body}</Text>
    </View>
  );
}

export function PieceNames({ pieces }: { pieces: readonly ShownPiece[] }) {
  const navy = useSheetTone() === 'navy';
  return (
    <View style={[styles.pieces, navy && styles.noteNavy]}>
      {pieces.map((piece, index) => (
        <View
          key={piece.id}
          style={[
            styles.pieceRow,
            index < pieces.length - 1 && styles.pieceBorder,
            navy && { borderBottomColor: Closet.edge },
          ]}>
          <Text
            style={[
              styles.pieceName,
              navy && styles.onNavy,
              piece.missing && (navy ? styles.mutedOnNavy : styles.pieceMissing),
            ]}
            numberOfLines={1}>
            {upperFirst(piece.name)}
          </Text>
          <Text style={[styles.pieceMeta, navy && styles.mutedOnNavy]} numberOfLines={1}>
            {piece.missing
              ? 'No longer in your closet'
              : piece.source === 'shop'
                ? piece.brandName || 'Closette Shop'
                : pieceSlotLabel(piece)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: Closet.lining },
  navySheet: { flex: 1, ...Surface.room },
  navyBar: { paddingTop: 8 },
  toolbar: { paddingHorizontal: PageGutter, gap: 14, paddingBottom: 14 },
  content: { paddingHorizontal: PageGutter, paddingTop: 2, gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 10 },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.6 },
  note: {
    borderRadius: 16,
    padding: 18,
    gap: 4,
    backgroundColor: Closet.paper,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  noteNavy: { borderColor: Closet.edge, ...Surface.drawer },
  noteTitle: { ...Type.headingSmall, color: Closet.ink },
  noteBody: { ...Type.small, color: Closet.mutedInk },
  onNavy: { color: Closet.ivory },
  mutedOnNavy: { color: Closet.muted },
  pieces: {
    borderRadius: 16,
    paddingHorizontal: 16,
    backgroundColor: Closet.paper,
    borderWidth: 1,
    borderColor: Closet.linen,
  },
  pieceRow: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pieceBorder: { borderBottomWidth: 1, borderBottomColor: Closet.linen },
  pieceName: { flexShrink: 1, ...Type.label, color: Closet.ink },
  pieceMissing: { color: Closet.mutedInk },
  pieceMeta: { ...Type.small, color: Closet.mutedInk },
});
