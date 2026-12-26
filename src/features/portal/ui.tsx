import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ClosetButton, Hook, Icons, OakShelf, type ClosetIcon } from '@/components/closet';
import { Closet, PageGutter, Surface, Type, Typeface } from '@/constants/theme';
import { usePortalLayout } from '@/features/portal/useLayout';

/** The parts every portal page is made of. Only the web portal uses these. */

export const PortalIcons = {
  download: { ios: 'square.and.arrow.down', android: 'download', web: 'download' },
  upload: { ios: 'square.and.arrow.up', android: 'upload', web: 'upload' },
  chat: { ios: 'message', android: 'chat', web: 'chat' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  eye: { ios: 'eye', android: 'visibility', web: 'visibility' },
  photo: { ios: 'photo', android: 'image', web: 'image' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  up: { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up' },
  down: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  left: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  right: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  file: { ios: 'doc.badge.arrow.up', android: 'upload_file', web: 'upload_file' },
} as const satisfies Record<string, ClosetIcon>;

/** Page title, buttons on the right, and everything under it. */
export function PortalPage({
  title,
  subtitle,
  back,
  actions,
  narrow = false,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { label: string; onPress: () => void };
  actions?: ReactNode;
  /** For short forms. */
  narrow?: boolean;
  children?: ReactNode;
}) {
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={[styles.pageContent, narrow && styles.pageNarrow]}
      keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <View style={styles.headWords}>
          {back ? (
            <Pressable accessibilityRole="button" hitSlop={8} onPress={back.onPress} style={styles.back}>
              <SymbolView name={Icons.back} size={15} tintColor={Closet.mutedInk} />
              <Text style={styles.backText}>{back.label}</Text>
            </Pressable>
          ) : null}
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {typeof subtitle === 'string' ? <Text style={styles.subtitle}>{subtitle}</Text> : subtitle}
        </View>
        {actions ? <View style={styles.headActions}>{actions}</View> : null}
      </View>
      {children}
    </ScrollView>
  );
}

export function PortalCard({
  title,
  meta,
  right,
  tone = 'plain',
  style,
  children,
}: {
  title?: string;
  meta?: string;
  right?: ReactNode;
  tone?: 'plain' | 'alert';
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.card, tone === 'alert' && styles.cardAlert, style]}>
      {title || right ? (
        <View style={styles.cardHead}>
          <View style={styles.cardWords}>
            {title ? (
              <Text accessibilityRole="header" style={styles.cardTitle}>
                {title}
              </Text>
            ) : null}
            {meta ? <Text style={styles.cardMeta}>{meta}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Side by side on a computer, one under the other on a phone. */
export function Columns({ children }: { children: ReactNode }) {
  const { isWide } = usePortalLayout();
  return <View style={isWide ? styles.columns : styles.stack}>{children}</View>;
}

export function Column({ flex = 1, children }: { flex?: number; children: ReactNode }) {
  const { isWide } = usePortalLayout();
  return <View style={[styles.stack, isWide && { flex, minWidth: 0 }]}>{children}</View>;
}

/** Buttons, pills or links that wrap when there is no room. */
export function Line({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.line, style]}>{children}</View>;
}

export type StatItem = {
  label: string;
  value: string | number;
  note?: string;
  tone?: 'good' | 'bad' | 'brass';
};

export function Stats({ items }: { items: StatItem[] }) {
  const { isWide } = usePortalLayout();
  return (
    <View style={styles.stats}>
      {items.map((item) => (
        <View key={item.label} style={[styles.stat, !isWide && styles.statNarrow]}>
          <Text style={styles.statLabel}>{item.label}</Text>
          <Text style={[styles.statValue, !isWide && styles.statValueNarrow]} numberOfLines={1}>
            {typeof item.value === 'number' ? item.value.toLocaleString('en-US') : item.value.replace(/\.00$/, '')}
          </Text>
          {item.note ? (
            <Text
              style={[
                styles.statNote,
                item.tone === 'good' && { color: Closet.oliveInk },
                item.tone === 'bad' && { color: Closet.rustInk },
                item.tone === 'brass' && { color: Closet.brassInk },
              ]}>
              {item.note}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export type Option<T extends string> = { id: T; label: string };

/** A few choices in one linen bar. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segments}>
      {options.map((option) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.id)}
            style={[styles.segment, on && styles.segmentOn]}>
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The browser's own dropdown, so the keyboard and screen readers work with it. */
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Read out loud, not shown. */
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { isWide } = usePortalLayout();
  return (
    <View style={isWide ? styles.select : styles.selectNarrow}>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        style={{
          appearance: 'none',
          WebkitAppearance: 'none',
          width: '100%',
          height: 42,
          margin: 0,
          paddingLeft: 18,
          paddingRight: 40,
          border: `1px solid ${Closet.linen}`,
          borderRadius: 21,
          backgroundColor: Closet.paper,
          color: Closet.ink,
          fontFamily: `${Typeface.bodyStrong}, sans-serif`,
          fontSize: 13,
          textOverflow: 'ellipsis',
          cursor: 'pointer',
        }}>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <View pointerEvents="none" style={styles.selectArrow}>
        <SymbolView name={PortalIcons.down} size={18} tintColor={Closet.mutedInk} />
      </View>
    </View>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <View style={styles.search}>
      <SymbolView name={PortalIcons.search} size={18} tintColor={Closet.mutedInk} />
      <TextInput
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={Closet.mutedInk}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.searchInput}
      />
    </View>
  );
}

export type Tone = 'brass' | 'navy' | 'olive' | 'rust' | 'grey';

const TONES: Record<Tone, { backgroundColor: string; color: string }> = {
  brass: { backgroundColor: '#F1E2C3', color: '#7A571E' },
  navy: { backgroundColor: Closet.ink, color: Closet.ivory },
  olive: { backgroundColor: '#E0E5D0', color: '#4A5D28' },
  rust: { backgroundColor: '#F3DCD2', color: Closet.rustInk },
  grey: { backgroundColor: '#E4E4E1', color: Closet.mutedInk },
};

export function Pill({ label, tone }: { label: string; tone: Tone }) {
  const { backgroundColor, color } = TONES[tone];
  return (
    <View style={[styles.pill, { backgroundColor }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

/** The navy strip for something that needs doing. */
export function Notice({
  title,
  body,
  icon,
  action,
  onAction,
  busy = false,
  children,
}: {
  title: string;
  body?: string;
  icon?: ClosetIcon;
  action?: string;
  onAction?: () => void;
  busy?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={styles.notice}>
      {icon ? <SymbolView name={icon} size={24} tintColor={Closet.brassLight} /> : <Hook size={22} />}
      <View style={styles.noticeWords}>
        <Text style={styles.noticeTitle}>{title}</Text>
        {body ? <Text style={styles.noticeBody}>{body}</Text> : null}
      </View>
      {children}
      {action && onAction ? <ClosetButton label={action} compact busy={busy} onPress={onAction} /> : null}
    </View>
  );
}

export function Thumb({ uri, size = 44 }: { uri?: string | null; size?: number }) {
  return (
    <View style={[styles.thumb, { width: size, height: size }]}>
      {uri ? <Image source={{ uri }} style={styles.thumbImage} contentFit="contain" transition={120} /> : null}
    </View>
  );
}

export function LetterCircle({ name, dark = false }: { name: string; dark?: boolean }) {
  return (
    <View style={[styles.letter, dark && styles.letterDark]}>
      <Text style={[styles.letterText, dark && { color: Closet.ivory }]}>
        {name.trim().slice(0, 1).toUpperCase() || '?'}
      </Text>
    </View>
  );
}

/** A name with a share of the longest one under it. */
export function BarRow({
  label,
  value,
  share,
  imageUrl,
  onPress,
}: {
  label: string;
  value: string;
  /** From 0 to 1. */
  share: number;
  imageUrl?: string | null;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'link' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={styles.barRow}>
      {imageUrl !== undefined ? <Thumb uri={imageUrl} /> : null}
      <View style={styles.barWords}>
        <View style={styles.barLine}>
          <Text style={styles.strong} numberOfLines={1}>
            {label}
          </Text>
          <Text style={styles.barValue}>{value}</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%` }]} />
        </View>
      </View>
    </Pressable>
  );
}

export function TextAction({
  label,
  onPress,
  tone = 'brass',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'brass' | 'muted' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={disabled && styles.dimmed}>
      <Text
        style={[
          styles.action,
          tone === 'muted' && { color: Closet.mutedInk },
          tone === 'danger' && { color: Closet.rustInk },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A name on the left, its value on the right. */
export function Fact({ label, value, last = false }: { label: string; value: ReactNode; last?: boolean }) {
  return (
    <View style={[styles.fact, !last && styles.factLine]}>
      <Text style={styles.factLabel}>{label}</Text>
      {typeof value === 'string' || typeof value === 'number' ? (
        <Text style={styles.factValue}>{value}</Text>
      ) : (
        value
      )}
    </View>
  );
}

export type TableColumn<Row> = {
  key: string;
  title?: string;
  /** Share of the free width. Leave out when `width` is set. */
  flex?: number;
  width?: number;
  render: (row: Row) => ReactNode;
};

/** A table on a computer. On a phone each row becomes a small stack. */
export function DataTable<Row>({
  columns,
  rows,
  keyOf,
  onOpen,
  more,
}: {
  columns: TableColumn<Row>[];
  rows: Row[];
  keyOf: (row: Row) => string;
  onOpen?: (row: Row) => void;
  /** Something under a row, such as its details. */
  more?: (row: Row) => ReactNode;
}) {
  const { isWide } = usePortalLayout();
  const size = (column: TableColumn<Row>): ViewStyle =>
    column.width ? { width: column.width } : { flex: column.flex ?? 1, minWidth: 0 };
  return (
    <View>
      {isWide ? (
        <View style={styles.tableHead}>
          {columns.map((column) => (
            <Text key={column.key} style={[styles.th, size(column)]}>
              {column.title ?? ''}
            </Text>
          ))}
        </View>
      ) : null}
      {rows.map((row, index) => {
        const cells = columns.map((column, at) =>
          isWide ? (
            <View key={column.key} style={size(column)}>
              {cell(column.render(row))}
            </View>
          ) : (
            <View key={column.key} style={at === 0 ? undefined : styles.phoneCell}>
              {at > 0 && column.title ? <Text style={styles.phoneTitle}>{column.title}</Text> : null}
              <View style={styles.phoneValue}>{cell(column.render(row))}</View>
            </View>
          ),
        );
        const look = isWide ? styles.row : styles.phoneRow;
        return (
          <View key={keyOf(row)} style={(index > 0 || isWide) && styles.rowLine}>
            {onOpen ? (
              <Pressable accessibilityRole="link" onPress={() => onOpen(row)} style={look}>
                {cells}
              </Pressable>
            ) : (
              <View style={look}>{cells}</View>
            )}
            {more?.(row)}
          </View>
        );
      })}
    </View>
  );
}

function cell(value: ReactNode) {
  return typeof value === 'string' || typeof value === 'number' ? <Text style={styles.td}>{value}</Text> : value;
}

/** Bold text with a small line under it, for the first cell of a row. */
export function TwoLines({
  title,
  detail,
  imageUrl,
  before,
}: {
  title: string;
  detail?: string | null;
  imageUrl?: string | null;
  before?: ReactNode;
}) {
  return (
    <View style={styles.two}>
      {imageUrl !== undefined ? <Thumb uri={imageUrl} /> : null}
      {before}
      <View style={styles.twoWords}>
        <Text style={styles.strong} numberOfLines={1}>
          {title}
        </Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

/** Product cards, four in a row on a computer. */
export function Grid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

/** A product standing on its shelf, with its labels and buttons under it. */
export function ProductTile({
  name,
  price,
  oldPrice,
  detail,
  imageUrl,
  onOpen,
  children,
}: {
  name: string;
  price?: string | null;
  oldPrice?: string | null;
  detail?: string;
  imageUrl: string | null;
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const { isWide } = usePortalLayout();
  return (
    <View style={[styles.tile, isWide && styles.tileWide]}>
      <Pressable
        accessibilityRole={onOpen ? 'link' : undefined}
        accessibilityLabel={name}
        disabled={!onOpen}
        onPress={onOpen}>
        <View style={styles.tilePhoto}>
          <View pointerEvents="none" style={styles.tileLight} />
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.thumbImage} contentFit="contain" transition={120} />
          ) : (
            <View style={styles.tileEmpty}>
              <SymbolView name={Icons.hanger} size={56} tintColor={Closet.linen} />
            </View>
          )}
        </View>
        <OakShelf height={8} />
        <View style={styles.tileHead}>
          <View style={styles.tileNames}>
            <Text style={styles.strong} numberOfLines={1}>
              {name}
            </Text>
            {detail ? (
              <Text style={styles.detail} numberOfLines={1}>
                {detail}
              </Text>
            ) : null}
          </View>
          <View style={styles.tilePrices}>
            {price ? <Text style={styles.strong}>{price}</Text> : null}
            {oldPrice ? <Text style={styles.oldPrice}>{oldPrice}</Text> : null}
          </View>
        </View>
      </Pressable>
      <View style={styles.tileBody}>{children}</View>
    </View>
  );
}

/** A round button that opens the photo picker. */
export function PhotoCircle({
  uri,
  letter,
  label,
  onPress,
  size = 92,
}: {
  uri?: string | null;
  letter: string;
  label: string;
  onPress: () => void;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.photoCircle, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image source={{ uri }} style={styles.thumbImage} contentFit="cover" />
      ) : (
        <Text style={styles.photoLetter}>{letter.trim().slice(0, 1).toUpperCase() || '?'}</Text>
      )}
    </Pressable>
  );
}

/** Fields next to each other that wrap when there is no room. */
export function Fields({ children }: { children: ReactNode[] }) {
  return (
    <View style={styles.fields}>
      {children.map((child, index) => (
        <View key={index} style={styles.fieldCell}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Shared text looks, for the odd line that isn't one of the parts above. */
export const portalText = StyleSheet.create({
  strong: { ...Type.label, color: Closet.ink },
  body: { ...Type.body, color: Closet.ink },
  muted: { ...Type.small, color: Closet.mutedInk },
  label: { ...Type.smallBold, color: Closet.mutedInk },
  error: { ...Type.smallBold, color: Closet.rustInk },
  good: { ...Type.smallBold, color: Closet.oliveInk },
});

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  tile: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 230,
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.lining,
    boxShadow: '0px 4px 14px rgba(110, 78, 30, 0.07)',
  },
  // Keeps a last row that isn't full at the size of the others.
  tileWide: { maxWidth: 276 },
  tilePhoto: { height: 190, padding: 14, backgroundColor: Closet.paper },
  tileLight: { position: 'absolute', top: 0, right: 0, left: 0, height: 26, ...Surface.light },
  tileEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tileHead: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 13 },
  tileNames: { flex: 1, minWidth: 0 },
  tilePrices: { alignItems: 'flex-end' },
  tileBody: { flexGrow: 1, gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
  oldPrice: { ...Type.small, color: Closet.mutedInk, textDecorationLine: 'line-through' },
  photoCircle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Closet.brass,
    backgroundColor: Closet.lining,
  },
  photoLetter: { ...Type.display, color: Closet.ink },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  fieldCell: { flexGrow: 1, flexShrink: 1, flexBasis: 130 },
  page: { flex: 1, backgroundColor: Closet.ivory },
  pageContent: { paddingHorizontal: PageGutter, paddingTop: 34, paddingBottom: 64, gap: 20 },
  pageNarrow: { width: '100%', maxWidth: 760 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  headWords: { flexShrink: 1, gap: 2 },
  headActions: { flexShrink: 1, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 2 },
  backText: { ...Type.small, color: Closet.mutedInk },
  title: { ...Type.display, color: Closet.ink },
  subtitle: { ...Type.body, color: Closet.mutedInk },
  card: {
    gap: 16,
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.lining,
    boxShadow: '0px 4px 14px rgba(110, 78, 30, 0.07)',
  },
  cardAlert: { borderColor: Closet.rust },
  cardHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardWords: { flexShrink: 1, gap: 2 },
  cardTitle: { ...Type.heading, color: Closet.ink },
  cardMeta: { ...Type.small, color: Closet.mutedInk },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  stack: { gap: 18 },
  line: { flexShrink: 1, maxWidth: '100%', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  stat: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 140,
    minWidth: 130,
    minHeight: 104,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.lining,
    boxShadow: '0px 4px 14px rgba(110, 78, 30, 0.07)',
  },
  statNarrow: { paddingHorizontal: 15, paddingVertical: 13 },
  statValueNarrow: { fontSize: 25, lineHeight: 34 },
  statLabel: { ...Type.small, color: Closet.mutedInk },
  statValue: { fontFamily: Typeface.displayLight, fontSize: 28, lineHeight: 38, color: Closet.ink },
  statNote: { ...Type.tiny, color: Closet.mutedInk },
  segments: {
    flexShrink: 1,
    maxWidth: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 4,
    borderRadius: 21,
    backgroundColor: Closet.linen,
  },
  segment: { height: 34, paddingHorizontal: 15, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: Closet.ink },
  segmentText: { ...Type.smallBold, color: Closet.ink },
  segmentTextOn: { color: Closet.ivory },
  select: { minWidth: 148, maxWidth: 240 },
  selectNarrow: { flexGrow: 1, flexBasis: 130, minWidth: 130, maxWidth: '100%' },
  selectArrow: { position: 'absolute', top: 12, right: 14 },
  search: {
    flexGrow: 1,
    flexBasis: 260,
    height: 42,
    borderRadius: 21,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.paper,
  },
  searchInput: { flex: 1, height: 40, fontFamily: Typeface.body, fontSize: 14, color: Closet.ink },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 11, paddingVertical: 4, borderRadius: 13 },
  pillText: { ...Type.tiny },
  notice: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
    paddingVertical: 17,
    borderRadius: 18,
    backgroundColor: Closet.ink,
  },
  noticeWords: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 1 },
  noticeTitle: { ...Type.label, color: Closet.ivory },
  noticeBody: { ...Type.small, color: Closet.muted },
  thumb: {
    padding: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.paper,
  },
  thumbImage: { width: '100%', height: '100%' },
  letter: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.linen,
  },
  letterDark: { borderWidth: 1.5, borderColor: Closet.brass, backgroundColor: Closet.ink },
  letterText: { ...Type.headingSmall, color: Closet.ink },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barWords: { flex: 1, minWidth: 0, gap: 6 },
  barLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  barValue: { ...Type.small, color: Closet.mutedInk },
  track: { height: 7, borderRadius: 4, overflow: 'hidden', backgroundColor: Closet.linen },
  fill: { height: '100%', borderRadius: 4, backgroundColor: Closet.edge },
  strong: { flexShrink: 1, ...Type.label, color: Closet.ink },
  detail: { ...Type.small, color: Closet.mutedInk },
  action: { ...Type.smallBold, color: Closet.brassInk },
  dimmed: { opacity: 0.5 },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, paddingVertical: 12 },
  factLine: { borderBottomWidth: 1, borderBottomColor: Closet.linen },
  factLabel: { ...Type.body, color: Closet.mutedInk },
  factValue: { flexShrink: 1, textAlign: 'right', ...Type.label, color: Closet.ink },
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 6, paddingBottom: 10 },
  th: { ...Type.tiny, color: Closet.mutedInk },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 6, paddingVertical: 11 },
  rowLine: { borderTopWidth: 1, borderTopColor: Closet.linen },
  phoneRow: { gap: 8, paddingVertical: 14 },
  phoneCell: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  phoneTitle: { width: 96, ...Type.small, color: Closet.mutedInk },
  phoneValue: { flex: 1, minWidth: 0 },
  td: { ...Type.body, color: Closet.ink },
  two: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  twoWords: { flex: 1, minWidth: 0, gap: 1 },
});
