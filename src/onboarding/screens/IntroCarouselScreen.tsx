import { Image, type ImageSource } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { type ComponentRef, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, Hook, IconButton, Icons, LitBox, Wordmark } from '@/components/closet';
import { Closet, PageGutter, Shadow, Surface, Type } from '@/constants/theme';

interface IntroCarouselScreenProps {
  onDone: () => void;
  onExit?: () => void;
}

const SLIDES = [
  {
    title: 'Snap it. We sort it.',
    body: 'Photograph any piece and Closette tags its type, color and vibe in seconds.',
    action: 'Next',
  },
  {
    title: 'Outfits that read the sky',
    body: 'Muse mixes your own clothes with today’s weather, then picks the look.',
    action: 'Next',
  },
  {
    title: 'Try it on, for real',
    body: 'Preview pieces on your own photo with See it on me, then make the app yours.',
    action: 'Start',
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
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {page > 0 || onExit ? (
            <IconButton
              icon={Icons.back}
              label={page > 0 ? 'Previous slide' : 'Back to welcome'}
              size={36}
              onPress={goBack}
            />
          ) : null}
          <Wordmark size={24} />
        </View>
        <Pressable accessibilityRole="button" onPress={onDone} hitSlop={12}>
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

      <View style={styles.words}>
        <Text accessibilityRole="header" style={styles.title}>
          {slide.title}
        </Text>
        <Text style={styles.body}>{slide.body}</Text>
      </View>

      <View style={styles.footer}>
        <View
          accessible
          accessibilityLabel={`Slide ${page + 1} of ${SLIDES.length}`}
          style={styles.dots}>
          {SLIDES.map((item, index) =>
            index === page ? <Hook key={item.title} size={22} /> : <View key={item.title} style={styles.dot} />,
          )}
        </View>
        <ClosetButton label={slide.action} onPress={goNext} style={styles.next} />
      </View>
    </SafeAreaView>
  );
}

function Garment({ source, place }: { source: ImageSource | number; place: ViewStyle }) {
  return <Image source={source} style={[styles.garment, place]} contentFit="contain" />;
}

function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <View style={styles.tagDot} />
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

function SnapCard() {
  return (
    <LitBox rail style={styles.card}>
      <View style={styles.cardBody}>
        <Garment
          source={require('@/assets/images/closet/navyknit.webp')}
          place={{ left: '19%', top: '14%', width: '62%', height: '62%' }}
        />
        <View style={styles.tagged}>
          <SymbolView name={Icons.check} size={14} tintColor={Closet.ink} />
          <Text style={styles.taggedText}>Auto-tagged</Text>
        </View>
        <View style={styles.tags}>
          <Tag label="Navy top" />
          <Tag label="Cotton" />
          <Tag label="Casual" />
        </View>
      </View>
    </LitBox>
  );
}

function WeatherCard() {
  return (
    <LitBox
      shelf
      badge="18° in Beirut"
      badgeIcon={{ ios: 'cloud.rain', android: 'rainy', web: 'rainy' }}
      style={styles.card}>
      <View style={styles.cardBody}>
        <Garment
          source={require('@/assets/images/closet/trench.webp')}
          place={{ left: '6%', top: '13%', width: '37%', height: '60%' }}
        />
        <Garment
          source={require('@/assets/images/closet/camelknit.webp')}
          place={{ left: '47%', top: '10%', width: '32%', height: '36%' }}
        />
        <Garment
          source={require('@/assets/images/closet/trousers.webp')}
          place={{ left: '60%', top: '46%', width: '30%', height: '52%' }}
        />
        <Garment
          source={require('@/assets/images/closet/loafers.webp')}
          place={{ left: '18%', top: '77%', width: '20%', height: '22%' }}
        />
      </View>
    </LitBox>
  );
}

function TryOnCard() {
  return (
    <LitBox style={styles.card}>
      <View style={styles.photos}>
        <View style={styles.photo}>
          <Image
            source={require('@/assets/images/closet/photo-before.jpg')}
            style={styles.photoImage}
            contentFit="cover"
          />
          <View style={styles.photoTag}>
            <Tag label="Your photo" />
          </View>
        </View>
        <View style={styles.photoRail} />
        <View style={styles.photo}>
          <Image
            source={require('@/assets/images/closet/photo-after.jpg')}
            style={styles.photoImage}
            contentFit="cover"
          />
          <View style={styles.photoTag}>
            <Tag label="See it on me" />
          </View>
        </View>
      </View>
    </LitBox>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, ...Surface.room },
  topBar: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skipText: { ...Type.label, color: Closet.brass },
  pager: { flex: 1 },
  slidePage: { paddingHorizontal: PageGutter, paddingVertical: 14 },
  card: { flex: 1 },
  cardBody: { flex: 1 },
  garment: { position: 'absolute' },
  tagged: {
    position: 'absolute',
    top: '12%',
    right: 14,
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    ...Surface.brass,
    ...Shadow.small,
  },
  taggedText: { ...Type.tiny, color: Closet.ink },
  tags: {
    position: 'absolute',
    right: 0,
    bottom: 34,
    left: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  tag: {
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Closet.ink,
  },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Closet.brass },
  tagText: { ...Type.smallBold, color: Closet.ivory },
  photos: { flex: 1, flexDirection: 'row' },
  photo: { flex: 1, overflow: 'hidden' },
  photoImage: { width: '100%', height: '100%' },
  photoRail: { width: 5, ...Surface.metal },
  photoTag: { position: 'absolute', right: 0, bottom: 18, left: 0, alignItems: 'center' },
  words: { minHeight: 172, paddingHorizontal: PageGutter, paddingTop: 14, gap: 10 },
  title: { ...Type.display, color: Closet.ivory },
  body: { ...Type.body, color: Closet.muted },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
    paddingBottom: 18,
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Closet.edge },
  next: { width: 150 },
});
