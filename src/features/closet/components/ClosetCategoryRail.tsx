import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useEffect } from 'react';

import { Colors, Typeface } from '@/constants/theme';
import {
  CLOSET_BUCKETS,
  type ClosetBucket,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  selected: ClosetBucket;
  counts: Record<ClosetBucket, number>;
  onSelect: (bucket: ClosetBucket) => void;
};

function CategoryTab({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}) {
  const progress = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    progress.value = withSpring(active ? 1 : 0, { damping: 18, stiffness: 220 });
  }, [active, progress]);

  const underlineStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 0.4 + progress.value * 0.6 }],
    opacity: progress.value,
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={styles.tab}>
      <Text style={[styles.label, active && styles.labelActive]}>
        {label}
        <Text style={[styles.count, active && styles.countActive]}>
          {count > 0 ? `  ${count}` : ''}
        </Text>
      </Text>
      <Animated.View style={[styles.underline, underlineStyle]} />
    </Pressable>
  );
}

export function ClosetCategoryRail({ selected, counts, onSelect }: Props) {
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {CLOSET_BUCKETS.map((bucket) => (
          <CategoryTab
            key={bucket.id}
            label={bucket.label}
            count={counts[bucket.id]}
            active={selected === bucket.id}
            onPress={() => onSelect(bucket.id)}
          />
        ))}
      </ScrollView>
      <View style={styles.hairline} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 18,
    paddingRight: 12,
    paddingBottom: 10,
  },
  tab: {
    alignItems: 'flex-start',
    minWidth: 44,
  },
  label: {
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.textSecondary,
    letterSpacing: 0.2,
  },
  labelActive: {
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  count: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.slate,
  },
  countActive: {
    color: Colors.light.navySoft,
  },
  underline: {
    marginTop: 8,
    height: 2,
    width: '100%',
    borderRadius: 2,
    backgroundColor: Colors.light.primary,
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.light.border,
    marginTop: -1,
  },
});
