import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import {
  familySwatch,
  shadeLabel,
  shadeSwatch,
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
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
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
              <View style={[styles.ring, active && styles.ringOn]}>
                <View
                  style={[styles.swatch, { backgroundColor: familySwatch(group.family) }]}
                />
              </View>
              <Text style={[styles.familyText, active && styles.familyTextOn]}>
                {shadeLabel(group.family)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {open ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.shades}>
          <ShadeTag
            label={`All ${open.family}`}
            count={open.count}
            active={!shade}
            onPress={() => onSelect(open.family, null)}
          />
          {open.shades.map((item) => (
            <ShadeTag
              key={item.shade}
              label={shadeLabel(item.shade)}
              count={item.count}
              swatch={shadeSwatch(item.shade)}
              active={shade === item.shade}
              onPress={() =>
                onSelect(open.family, shade === item.shade ? null : item.shade)
              }
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

function ShadeTag({
  label,
  count,
  swatch,
  active,
  onPress,
}: {
  label: string;
  count: number;
  swatch?: string | null;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${pieces(count)}`}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tag, active && styles.tagOn]}>
      {swatch ? <View style={[styles.tagSwatch, { backgroundColor: swatch }]} /> : null}
      <Text style={[styles.tagText, active && styles.tagTextOn]}>{label}</Text>
      <Text style={[styles.tagCount, active && styles.tagTextOn]}>{count}</Text>
    </Pressable>
  );
}

function pieces(count: number) {
  return `${count} piece${count === 1 ? '' : 's'}`;
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  families: { gap: 10, paddingRight: 8 },
  family: { width: 52, alignItems: 'center', gap: 4 },
  ring: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringOn: { borderColor: Colors.light.primary },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  familyText: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
  familyTextOn: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  shades: { gap: 8, paddingRight: 8 },
  tag: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  tagOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  tagSwatch: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  tagText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  tagCount: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  tagTextOn: { color: Colors.light.onPrimary },
});
