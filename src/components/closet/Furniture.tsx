import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Closet, PageGutter, Shadow, Surface, Type } from '@/constants/theme';

import { Hook } from './Brand';
import { IconButton, Icons, type ClosetIcon } from './Controls';

/** Title in the middle, back on the left, one action on the right. */
export function TopBar({
  title,
  onBack,
  close = false,
  right,
  style,
}: {
  title?: string;
  onBack?: () => void;
  /** Shows a cross instead of an arrow. */
  close?: boolean;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.topBar, style]}>
      <View style={styles.topSide}>
        {onBack ? (
          <IconButton icon={close ? Icons.close : Icons.back} label={close ? 'Close' : 'Back'} onPress={onBack} />
        ) : null}
      </View>
      <Text accessibilityRole="header" style={styles.topTitle} numberOfLines={1}>
        {title ?? ''}
      </Text>
      <View style={[styles.topSide, styles.topRight]}>{right}</View>
    </View>
  );
}

/** The big title at the top of a tab. */
export function PageHeading({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View style={styles.pageHeading}>
      <View style={styles.pageWords}>
        <Text accessibilityRole="header" style={styles.pageTitle} numberOfLines={1}>
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text style={styles.pageSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
      {right ? <View style={styles.pageRight}>{right}</View> : null}
    </View>
  );
}

export function SectionTitle({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="button" disabled={!onAction} hitSlop={8} onPress={onAction}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function OakShelf({ height = 12, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.oak, { height }, style]}>
      <View style={styles.oakEdge} />
    </View>
  );
}

export function BrassRail({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.rail, style]} />;
}

/** An ivory part of the closet with light falling in, and an oak shelf at the bottom if asked. */
export function LitBox({
  children,
  shelf = false,
  rail = false,
  badge,
  badgeIcon,
  style,
}: {
  children?: ReactNode;
  shelf?: boolean;
  /** A brass rail with the hook on it, along the top. */
  rail?: boolean;
  badge?: string | null;
  badgeIcon?: ClosetIcon;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.boxShadow, style]}>
      <View style={styles.box}>
        <View pointerEvents="none" style={styles.boxLight} />
        {rail ? (
          <View pointerEvents="none" style={styles.boxRail}>
            <BrassRail />
            <View style={styles.boxHook}>
              <Hook size={34} />
            </View>
          </View>
        ) : null}
        {children}
        {shelf ? <OakShelf height={14} /> : null}
        {badge ? (
          <View style={styles.badge}>
            {badgeIcon ? <SymbolView name={badgeIcon} size={15} tintColor={Closet.brassLight} /> : null}
            <Text style={styles.badgeText} numberOfLines={1}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Clothes standing on an oak shelf. */
export function ShelfRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.shelfRow, style]}>
      <View style={styles.shelfBack}>
        <View pointerEvents="none" style={styles.boxLight} />
        {children}
      </View>
      <OakShelf />
    </View>
  );
}

/** Empty hangers on a rail, for a place with nothing in it yet. */
export function EmptyHangers({ count = 3, lit = 0, onNavy = false }: { count?: number; lit?: number; onNavy?: boolean }) {
  return (
    <View style={styles.hangers} importantForAccessibility="no-hide-descendants">
      <BrassRail />
      <View style={styles.hangerRow}>
        {Array.from({ length: count }, (_, index) => (
          <SymbolView
            key={index}
            name={Icons.hanger}
            size={70}
            tintColor={index === lit ? Closet.brass : onNavy ? Closet.edge : Closet.linen}
          />
        ))}
      </View>
    </View>
  );
}

/** The brass bar at the top of an ivory sheet. */
export function SheetHandle() {
  return <View style={styles.handle} />;
}

export function SheetHeading({
  title,
  subtitle,
  onClose,
  back = false,
}: {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  back?: boolean;
}) {
  return (
    <View style={styles.sheetHeading}>
      <View style={styles.pageWords}>
        <Text accessibilityRole="header" style={styles.sheetTitle}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
      </View>
      {onClose ? (
        <IconButton
          icon={back ? Icons.back : Icons.close}
          label={back ? 'Back' : 'Close'}
          tone="linen"
          size={40}
          onPress={onClose}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: PageGutter,
  },
  topSide: { minWidth: 42, flexDirection: 'row', gap: 8 },
  topRight: { justifyContent: 'flex-end' },
  topTitle: { flex: 1, ...Type.heading, color: Closet.ivory, textAlign: 'center' },
  pageHeading: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pageWords: { flex: 1, gap: 2 },
  pageRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pageTitle: { ...Type.title, color: Closet.ivory },
  pageSubtitle: { ...Type.small, color: Closet.muted },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { flexShrink: 1, ...Type.heading, color: Closet.ivory },
  sectionAction: { ...Type.smallBold, color: Closet.brass },
  oak: { width: '100%', ...Surface.oak, ...Shadow.small },
  oakEdge: { height: 2, backgroundColor: 'rgba(240, 207, 160, 0.75)' },
  rail: { height: 4, width: '100%', borderRadius: 3, ...Surface.metal, ...Shadow.small },
  boxShadow: { borderRadius: 20, ...Shadow.large },
  box: { flexGrow: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: Closet.lining },
  boxLight: { position: 'absolute', top: 0, left: 0, right: 0, height: 56, ...Surface.light },
  boxRail: { position: 'absolute', top: 28, left: 0, right: 0, zIndex: 2 },
  boxHook: { position: 'absolute', top: -14, left: 0, right: 0, alignItems: 'center' },
  badge: {
    position: 'absolute',
    top: 12,
    left: 12,
    maxWidth: '85%',
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Closet.ink,
    zIndex: 20,
  },
  badgeText: { flexShrink: 1, ...Type.tiny, color: Closet.ivory },
  shelfRow: { ...Shadow.small, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  shelfBack: {
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    overflow: 'hidden',
    backgroundColor: Closet.lining,
  },
  hangers: { width: '100%' },
  hangerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: -12 },
  handle: { alignSelf: 'center', width: 54, height: 5, borderRadius: 3, marginTop: 10, ...Surface.metal },
  sheetHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  sheetTitle: { ...Type.title, color: Closet.ink },
  sheetSubtitle: { ...Type.smallBold, color: Closet.brassInk },
});
