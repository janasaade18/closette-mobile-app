import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';
import {
  familySwatch,
  shadeLabel,
  type ColorFamily,
} from '@/features/closet/utils/colorFamilies';
import type { ColorFamilyGroup } from '@/features/closet/utils/closetOrganize';

type Props = {
  groups: ColorFamilyGroup[];
  family: ColorFamily | null;
  shade: string | null;
  onSelect: (family: ColorFamily | null, shade: string | null) => void;
};

/** A swatch per color family; the open family lists its shades underneath. */
export function ClosetColorFilter({ groups, family, shade, onSelect }: Props) {
  const open = groups.find((group) => group.family === family) ?? null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Color</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.families}>
        {groups.map((group) => {
          const active = group.family === family;
          return (
            <Pressable
              key={group.family}
              accessibilityRole="button"
              accessibilityLabel={`${shadeLabel(group.family)}, ${pieces(group.count)}`}
              accessibilityState={{ selected: active, expanded: active }}
              onPress={() => onSelect(active ? null : group.family, null)}
              style={styles.family}>
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: familySwatch(group.family) },
                  active && styles.swatchOn,
                ]}
              />
              <Text style={[styles.familyText, active && { color: Closet.ink }]}>
                {shadeLabel(group.family)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {open ? (
        <View style={styles.shades}>
          <Chip
            label={`All ${open.family}`}
            onIvory
            on={!shade}
            onPress={() => onSelect(open.family, null)}
          />
          {open.shades.map((item) => (
            <Chip
              key={item.shade}
              label={shadeLabel(item.shade)}
              onIvory
              on={shade === item.shade}
              onPress={() => onSelect(open.family, shade === item.shade ? null : item.shade)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function pieces(count: number) {
  return `${count} piece${count === 1 ? '' : 's'}`;
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  title: { ...Type.headingSmall, color: Closet.ink },
  scroll: { marginHorizontal: -PageGutter },
  families: { gap: 18, paddingHorizontal: PageGutter },
  family: { alignItems: 'center', gap: 5, minWidth: 40 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: Closet.linen },
  swatchOn: { borderWidth: 3, borderColor: Closet.ink },
  familyText: { ...Type.tiny, color: Closet.mutedInk },
  shades: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
