import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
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

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { DAILY_SLOT_LABELS } from '@/features/daily/types';

import type { ShownPiece } from '../outfits';

export function OutfitSheet({
  title,
  onClose,
  onBack,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Shows a back arrow instead of a close button. */
  onBack?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onBack ?? onClose}>
      <KeyboardAvoidingView
        style={styles.sheet}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.toolbar, { paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={onBack ? 'Back' : 'Close'}
            onPress={onBack ?? onClose}
            style={styles.iconBtn}>
            <SymbolView
              name={
                onBack
                  ? { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }
                  : { ios: 'xmark', android: 'close', web: 'close' }
              }
              size={18}
              tintColor={Colors.light.primary}
            />
          </Pressable>
          <Text style={styles.toolbarTitle} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.iconSpace} />
        </View>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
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
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        half && styles.half,
        primary && styles.buttonPrimary,
        (disabled || pressed) && styles.dimmed,
      ]}>
      {busy ? (
        <ActivityIndicator
          size="small"
          color={primary ? Colors.light.onPrimary : Colors.light.primary}
        />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            styles.buttonText,
            primary && styles.buttonTextPrimary,
            kind === 'danger' && styles.buttonTextDanger,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function SheetNote({ title, body }: { title?: string; body: string }) {
  return (
    <View style={styles.note}>
      {title ? <Text style={styles.noteTitle}>{title}</Text> : null}
      <Text style={styles.noteBody}>{body}</Text>
    </View>
  );
}

export function PieceNames({ pieces }: { pieces: readonly ShownPiece[] }) {
  return (
    <View style={styles.pieces}>
      {pieces.map((piece, index) => (
        <View
          key={piece.id}
          style={[styles.pieceRow, index < pieces.length - 1 && styles.pieceBorder]}>
          <Text style={[styles.pieceName, piece.missing && styles.pieceMissing]} numberOfLines={1}>
            {piece.name}
          </Text>
          <Text style={styles.pieceMeta} numberOfLines={1}>
            {piece.missing
              ? 'No longer in your closet'
              : piece.source === 'shop'
                ? piece.brandName || 'Closette Shop'
                : DAILY_SLOT_LABELS[piece.slot]}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: Colors.light.canvas },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: PageGutter,
    paddingBottom: 12,
  },
  toolbarTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Typeface.display,
    fontSize: 19,
    color: Colors.light.primary,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  iconSpace: { width: 40 },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  buttonPrimary: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  dimmed: { opacity: 0.6 },
  buttonText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  buttonTextPrimary: { color: Colors.light.onPrimary },
  buttonTextDanger: { color: Colors.light.rust },
  note: {
    borderRadius: 22,
    padding: 18,
    gap: 6,
    backgroundColor: Colors.light.backgroundElement,
  },
  noteTitle: { fontFamily: Typeface.display, fontSize: 17, color: Colors.light.primary },
  noteBody: {
    fontFamily: Typeface.body,
    fontSize: 14,
    lineHeight: 21,
    color: Colors.light.textSecondary,
  },
  pieces: {
    borderRadius: 22,
    paddingHorizontal: 16,
    backgroundColor: Colors.light.backgroundElement,
  },
  pieceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 13,
  },
  pieceBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  pieceName: {
    flexShrink: 1,
    fontFamily: Typeface.bodyStrong,
    fontSize: 15,
    color: Colors.light.primary,
  },
  pieceMissing: { color: Colors.light.textSecondary },
  pieceMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
});
