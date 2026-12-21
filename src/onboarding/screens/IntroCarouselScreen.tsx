import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { type ComponentRef, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Typeface } from '@/constants/theme';
import PrimaryButton from '@/onboarding/components/PrimaryButton';

interface IntroCarouselScreenProps {
  onDone: () => void;
  onExit?: () => void;
}

const SLIDES = [
  {
    eyebrow: 'SMART CLOSET',
    title: 'Snap it. We sort it.',
    body: 'Photograph any piece and Closette tags its type, colour, and vibe in seconds.',
    action: 'Next',
  },
  {
    eyebrow: 'MUSE STYLIST',
    title: 'Outfits that read the sky',
    body: "Muse mixes your own clothes with today's weather and your plans.",
    action: 'Next',
  },
  {
    eyebrow: 'SEE IT ON ME',
    title: 'Try it on, for real',
    body: "Preview pieces on your own photo with See it on me, then make the app's colours yours.",
    action: "Let's go",
  },
] as const;

export default function IntroCarouselScreen({
  onDone,
  onExit,
}: IntroCarouselScreenProps) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(0);
  const slide = SLIDES[page];

  const scrollToPage = (nextPage: number) => {
    setPage(nextPage);
    scrollRef.current?.scrollTo({ x: nextPage * width, animated: true });
  };

  const goBack = () => {
    if (page > 0) {
      scrollToPage(page - 1);
      return;
    }
    onExit?.();
  };

  const goNext = () => {
    if (page === SLIDES.length - 1) {
      onDone();
      return;
    }
    scrollToPage(page + 1);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <View pointerEvents="none" style={styles.topOrb} />
      <View pointerEvents="none" style={styles.bottomOrb} />

      <View style={styles.topBar}>
        {page > 0 || onExit ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={page > 0 ? 'Previous slide' : 'Back to welcome'}
            onPress={goBack}
            hitSlop={8}
            style={styles.backBtn}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
              size={18}
              tintColor={Colors.light.primary}
            />
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}

        <Text style={styles.brand}>CLOSETTE</Text>

        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          hitSlop={8}
          style={styles.skipBtn}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const index = Math.round(event.nativeEvent.contentOffset.x / width);
          if (index >= 0 && index < SLIDES.length) {
            setPage(index);
          }
        }}
        style={styles.pager}>
        <View style={[styles.slidePage, { width }]}>
          <SnapCard />
        </View>
        <View style={[styles.slidePage, { width }]}>
          <WeatherCard />
        </View>
        <View style={[styles.slidePage, { width }]}>
          <TryOnCard />
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Text style={styles.eyebrow}>{slide.eyebrow}</Text>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>

        <View style={styles.dots}>
          {SLIDES.map((item, index) => (
            <View
              key={item.title}
              style={[styles.dot, index === page && styles.dotActive]}
            />
          ))}
        </View>

        <PrimaryButton title={slide.action} onPress={goNext} bottomSpacing={8} />
      </View>
    </SafeAreaView>
  );
}

function SnapCard() {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.pillMuted}>
          <SymbolView
            name={{ ios: 'camera.viewfinder', android: 'photo_camera', web: 'photo_camera' }}
            size={14}
            tintColor={Colors.light.primary}
          />
          <Text style={styles.pillMutedText}>Auto-tagged</Text>
        </View>
        <Text style={styles.cardMeta}>98% match</Text>
      </View>

      <View style={styles.scanFrame}>
        <View style={[styles.corner, styles.cornerTL]} />
        <View style={[styles.corner, styles.cornerTR]} />
        <View style={[styles.corner, styles.cornerBL]} />
        <View style={[styles.corner, styles.cornerBR]} />
        <View style={styles.iconBadge}>
          <SymbolView
            name={{ ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' }}
            size={42}
            tintColor={Colors.light.onPrimary}
          />
        </View>
      </View>

      <View style={styles.tagRow}>
        <View style={styles.tagPrimary}>
          <Text style={styles.tagPrimaryText}>Navy Top</Text>
        </View>
        <View style={styles.tagSoft}>
          <Text style={styles.tagSoftText}>Cotton</Text>
        </View>
        <View style={styles.tagSand}>
          <Text style={styles.tagSandText}>Casual</Text>
        </View>
      </View>
    </View>
  );
}

function WeatherCard() {
  return (
    <View style={styles.card}>
      <View style={styles.weatherHero}>
        <View style={styles.weatherIconCircle}>
          <SymbolView
            name={{ ios: 'cloud.sun.rain.fill', android: 'partly_cloudy_day', web: 'partly_cloudy_day' }}
            size={28}
            tintColor={Colors.light.onPrimary}
          />
        </View>
        <View style={styles.weatherCopy}>
          <Text style={styles.weatherTemp}>18° · Light rain</Text>
          <Text style={styles.weatherSub}>Muse picked a layered look</Text>
        </View>
      </View>

      <View style={styles.lookGrid}>
        <View style={[styles.lookTile, { backgroundColor: Colors.light.primary }]}>
          <Text style={styles.lookTileLight}>Trench</Text>
        </View>
        <View style={[styles.lookTile, { backgroundColor: Colors.light.slate }]}>
          <Text style={styles.lookTileLight}>Knit</Text>
        </View>
        <View style={[styles.lookTile, { backgroundColor: Colors.light.sand }]}>
          <Text style={styles.lookTileDark}>Trousers</Text>
        </View>
      </View>

      <View style={styles.cardFooterRow}>
        <SymbolView
          name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
          size={15}
          tintColor={Colors.light.primary}
        />
        <Text style={styles.cardFooterText}>Styled from pieces already in your closet</Text>
      </View>
    </View>
  );
}

function TryOnCard() {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.pillPrimary}>
          <SymbolView
            name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }}
            size={13}
            tintColor={Colors.light.onPrimary}
          />
          <Text style={styles.pillPrimaryText}>See it on me</Text>
        </View>
        <Text style={styles.cardMeta}>Photo try-on</Text>
      </View>

      <View style={styles.tryOnStage}>
        <View style={styles.photoCard}>
          <SymbolView
            name={{ ios: 'person.crop.rectangle.fill', android: 'person', web: 'person' }}
            size={46}
            tintColor={Colors.light.primary}
          />
          <Text style={styles.photoCardCaption}>Your photo</Text>
        </View>

        <View style={styles.plusCircle}>
          <Text style={styles.plusText}>+</Text>
        </View>

        <View style={[styles.photoCard, styles.photoCardAccent]}>
          <SymbolView
            name={{ ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' }}
            size={42}
            tintColor={Colors.light.onPrimary}
          />
          <Text style={styles.photoCardCaptionLight}>Any piece</Text>
        </View>
      </View>

      <View style={styles.paletteBar}>
        <Text style={styles.paletteLabel}>App theme</Text>
        <View style={styles.paletteDots}>
          {[
            Colors.light.primary,
            Colors.light.slate,
            Colors.light.sand,
            Colors.light.bubble,
          ].map((color, idx) => (
            <View
              key={color}
              style={[
                styles.paletteDot,
                { backgroundColor: color },
                idx === 0 && styles.paletteDotActive,
              ]}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
    overflow: 'hidden',
  },
  topOrb: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    right: -90,
    top: -60,
    backgroundColor: Colors.light.warmOrb,
    opacity: 0.7,
  },
  bottomOrb: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    left: -120,
    top: '38%',
    backgroundColor: Colors.light.coolOrb,
    opacity: 0.75,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpacer: {
    width: 40,
    height: 40,
  },
  brand: {
    fontSize: 13,
    letterSpacing: 4,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  skipBtn: {
    minWidth: 40,
    alignItems: 'flex-end',
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 14,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.textSecondary,
  },
  pager: {
    flex: 1,
  },
  slidePage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 30,
    padding: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 18,
    shadowColor: Colors.light.primary,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pillMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillMutedText: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  pillPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillPrimaryText: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.onPrimary,
  },
  cardMeta: {
    fontSize: 12,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  scanFrame: {
    height: 150,
    borderRadius: 22,
    backgroundColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  corner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: Colors.light.primary,
    opacity: 0.45,
  },
  cornerTL: {
    top: 14,
    left: 14,
    borderTopWidth: 2.5,
    borderLeftWidth: 2.5,
    borderTopLeftRadius: 6,
  },
  cornerTR: {
    top: 14,
    right: 14,
    borderTopWidth: 2.5,
    borderRightWidth: 2.5,
    borderTopRightRadius: 6,
  },
  cornerBL: {
    bottom: 14,
    left: 14,
    borderBottomWidth: 2.5,
    borderLeftWidth: 2.5,
    borderBottomLeftRadius: 6,
  },
  cornerBR: {
    bottom: 14,
    right: 14,
    borderBottomWidth: 2.5,
    borderRightWidth: 2.5,
    borderBottomRightRadius: 6,
  },
  iconBadge: {
    width: 82,
    height: 82,
    borderRadius: 26,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPrimary: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  tagPrimaryText: {
    color: Colors.light.onPrimary,
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
  },
  tagSoft: {
    backgroundColor: Colors.light.bubble,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  tagSoftText: {
    color: Colors.light.primary,
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
  },
  tagSand: {
    backgroundColor: Colors.light.sand,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
  },
  tagSandText: {
    color: Colors.light.primary,
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
  },
  weatherHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Colors.light.canvas,
    borderRadius: 20,
    padding: 14,
  },
  weatherIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weatherCopy: {
    flex: 1,
  },
  weatherTemp: {
    fontSize: 17,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  weatherSub: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  lookGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  lookTile: {
    flex: 1,
    height: 82,
    borderRadius: 18,
    padding: 12,
    justifyContent: 'flex-end',
  },
  lookTileLight: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  lookTileDark: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardFooterText: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    flex: 1,
  },
  tryOnStage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  photoCard: {
    flex: 1,
    height: 132,
    borderRadius: 20,
    backgroundColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoCardAccent: {
    backgroundColor: Colors.light.primary,
  },
  photoCardCaption: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  photoCardCaptionLight: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.onPrimary,
  },
  plusCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.light.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: {
    fontSize: 18,
    lineHeight: 20,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  paletteBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.light.canvas,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  paletteLabel: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.textSecondary,
  },
  paletteDots: {
    flexDirection: 'row',
    gap: 8,
  },
  paletteDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  paletteDotActive: {
    borderWidth: 2,
    borderColor: Colors.light.onPrimary,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 2.2,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 6,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 20,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.light.bubble,
  },
  dotActive: {
    width: 24,
    backgroundColor: Colors.light.primary,
  },
});
