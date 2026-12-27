import { StyleSheet, Text, View } from 'react-native';

import { ClosetButton, EmptyHangers, HookLoader, LitBox, OakShelf } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

export function ClosetLoadingState() {
  return (
    <View style={styles.shelves}>
      {[0, 1].map((shelf) => (
        <View key={shelf}>
          <View style={styles.shelf}>
            {[0, 1, 2].map((piece) => (
              <View key={piece} style={styles.ghost} />
            ))}
          </View>
          <OakShelf />
        </View>
      ))}
      <HookLoader body="Loading your closet…" />
    </View>
  );
}

export function ClosetErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.state}>
      <EmptyHangers count={3} lit={1} onNavy />
      <Text accessibilityRole="header" style={styles.title}>
        Couldn’t load your closet
      </Text>
      <Text style={styles.body}>{message}</Text>
      <ClosetButton label="Try again" onPress={onRetry} style={styles.button} />
    </View>
  );
}

export function ClosetEmptyState({
  filtered,
  onAdd,
  onClearFilters,
}: {
  filtered: boolean;
  onAdd: () => void;
  onClearFilters: () => void;
}) {
  return (
    <View style={styles.state}>
      {filtered ? (
        <EmptyHangers count={3} lit={1} onNavy />
      ) : (
        <LitBox shelf style={styles.wardrobe}>
          <View style={styles.wardrobeInside}>
            <EmptyHangers count={4} lit={1} />
            <OakShelf style={styles.middleShelf} />
          </View>
        </LitBox>
      )}
      <Text accessibilityRole="header" style={styles.title}>
        {filtered ? 'Nothing matches' : 'Your closet is empty'}
      </Text>
      <Text style={styles.body}>
        {filtered
          ? 'Try another color or category, or clear the search.'
          : 'Add your first piece and it will hang right here.'}
      </Text>
      <ClosetButton
        label={filtered ? 'Clear filters' : 'Add a piece'}
        onPress={filtered ? onClearFilters : onAdd}
        style={styles.button}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shelves: { gap: 16 },
  shelf: {
    height: 118,
    flexDirection: 'row',
    gap: 28,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    ...Surface.drawer,
  },
  ghost: { flex: 1, borderRadius: 10, backgroundColor: Closet.edge },
  state: { alignItems: 'center', gap: 6, paddingTop: 8 },
  wardrobe: { alignSelf: 'stretch' },
  wardrobeInside: { height: 270, paddingTop: 36 },
  middleShelf: { marginTop: 86 },
  title: { ...Type.title, color: Closet.ivory, textAlign: 'center', marginTop: 20 },
  body: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: 18 },
});
