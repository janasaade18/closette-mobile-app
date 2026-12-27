import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Chip,
  ClosetButton,
  EmptyHangers,
  Hook,
  HookLoader,
  IconButton,
  Icons,
  LitBox,
  SectionTitle,
  TopBar,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { tryOnParams } from '@/features/calendar/outfits';
import { ClosetGarmentSheet } from '@/features/closet/components/ClosetGarmentSheet';
import { confirmAndDeleteItem } from '@/features/closet/deleteItem';
import type { ClosetGarment } from '@/features/closet/types';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import { formatWeatherCondition } from '@/features/weather/useTodayWeather';
import { weatherIcon } from '@/features/weather/weatherIcon';
import { upperFirst } from '@/lib/text';

import { OccasionChips } from '../components/OccasionChips';
import { OutfitBoard } from '../components/OutfitBoard';
import { consumeDailyUpdateNotice, dismissedWorn } from '../dailyStore';
import { wornRecentlyLabel } from '../recentOutfits';
import { pieceAccessoryPlace, pieceSlotLabel, type DailyOutfitPiece } from '../types';
import { useDailyOutfit } from '../useDailyOutfit';

const QUICK_PROMPTS = [
  { label: 'Make it dressier', prompt: 'Make this outfit dressier using my closet.', shop: false },
  { label: 'Something warmer', prompt: 'Make this outfit warmer for today’s weather.', shop: false },
  { label: 'Swap the shoes', prompt: 'Swap the shoes in this outfit for another pair from my closet.', shop: false, piece: 'shoes' },
  { label: 'Find it in the shop', prompt: 'Find pieces in the shop that elevate or complete this outfit.', shop: true },
] as const;

function PieceThumbnail({ piece }: { piece: DailyOutfitPiece }) {
  const [failed, setFailed] = useState(false);
  if (!piece.imageUrl || failed) {
    return (
      <View style={styles.pieceThumb}>
        <SymbolView
          name={Icons.hanger}
          size={24}
          tintColor={Closet.oak}
        />
      </View>
    );
  }
  return (
    <View style={styles.pieceThumb}>
      <View style={styles.pieceLight} />
      <Image
        source={{ uri: piece.imageUrl }}
        style={styles.pieceThumbImg}
        contentFit="contain"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

export default function TodayOutfitScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const daily = useDailyOutfit();
  const [message, setMessage] = useState('');
  const [selectedGarment, setSelectedGarment] = useState<ClosetGarment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const pending = consumeDailyUpdateNotice();
      if (pending) {
        setNotice(pending);
        const timer = setTimeout(() => setNotice(null), 3500);
        return () => clearTimeout(timer);
      }
      return undefined;
    }, []),
  );

  const activeOutfit = daily.outfit ?? (daily.status === 'error' ? daily.yesterdayOutfit : null);
  const conditionText = formatWeatherCondition(daily.condition, daily.rainChance);
  const weatherWords =
    daily.temperature != null
      ? `${daily.temperature}°${conditionText ? ` and ${conditionText}` : ''}`
      : null;

  const weatherClause = (() => {
    if (daily.temperature != null) {
      return `${daily.temperature}°${conditionText ? ` ${conditionText}` : ''}`;
    }
    return daily.weatherOff ? 'the occasion' : "today's weather";
  })();

  const openMuseChat = (opts: { prompt?: string; piece?: string; shop?: boolean }) => {
    router.push({
      pathname: '/muse-chat',
      params: {
        context: 'daily',
        ...(opts.prompt ? { prompt: opts.prompt } : {}),
        ...(opts.piece ? { piece: opts.piece } : {}),
        ...(opts.shop ? { shop: '1' } : {}),
      },
    });
  };

  const handleOpenSeeItOnMe = () => {
    if (!activeOutfit) return;
    router.push({ pathname: '/see-it-on-me', params: tryOnParams(activeOutfit.pieces) });
  };

  const handlePiecePress = (piece: DailyOutfitPiece) => {
    if (piece.source === 'closet') {
      const garment = daily.garmentById.get(piece.id);
      if (garment) {
        setSelectedGarment(garment);
      }
      return;
    }
    if (piece.brandId) {
      router.push({ pathname: '/brands/[brandId]', params: { brandId: piece.brandId } });
      return;
    }
    Alert.alert(
      piece.name,
      `${piece.brandName || 'Closette Shop'}${piece.price != null ? ` · $${piece.price}` : ''}`,
    );
  };

  const handleSwapPiece = (piece: DailyOutfitPiece) => {
    const prompt = `Swap the ${piece.name} for something else from my closet that works with the rest of this outfit and ${weatherClause}.`;
    openMuseChat({ prompt, piece: pieceAccessoryPlace(piece) ?? piece.slot });
  };

  const handleDeleteGarment = async () => {
    if (!selectedGarment || !user?.id || deleting) return;
    const garment = selectedGarment;
    const shown = activeOutfit;
    const affected = Boolean(
      shown?.pieces.some((piece) => piece.id === garment.id && piece.source !== 'shop') ||
        shown?.dismissedPlanKey?.split(',').includes(garment.id),
    );
    try {
      const deleted = await confirmAndDeleteItem(garment, user, {
        profile,
        onConfirmed: () => setDeleting(true),
        onDeleted: () => setSelectedGarment(null),
      });
      if (deleted && affected) {
        await daily.refresh({ forceNew: false });
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleSendCustomPrompt = () => {
    const trimmed = message.trim();
    if (!trimmed) return;
    setMessage('');
    openMuseChat({ prompt: trimmed });
  };

  const badge = !activeOutfit
    ? null
    : activeOutfit.isYesterdayFallback
      ? 'Yesterday’s outfit'
      : activeOutfit.planned
        ? 'Planned for today'
        : weatherWords;

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TopBar
          title="Today"
          onBack={() => router.back()}
          right={
            <IconButton
              icon={{
                ios: activeOutfit?.saved ? 'bookmark.fill' : 'bookmark',
                android: activeOutfit?.saved ? 'bookmark' : 'bookmark_border',
                web: activeOutfit?.saved ? 'bookmark' : 'bookmark_border',
              }}
              label={activeOutfit?.saved ? 'Saved' : 'Save outfit'}
              selected={activeOutfit?.saved}
              disabled={!activeOutfit || daily.feedbackBusy}
              onPress={() => {
                void daily.toggleSave();
              }}
            />
          }
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}>
          {notice ? (
            <View style={styles.done}>
              <SymbolView
                name={{ ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' }}
                size={18}
                tintColor={Closet.olive}
              />
              <Text style={styles.doneText}>{notice}</Text>
            </View>
          ) : null}

          {!daily.hasLocation && !daily.weatherOff && !daily.weatherLoading ? (
            <Pressable accessibilityRole="button" onPress={() => setPlacesOpen(true)} style={styles.notice}>
              <SymbolView
                name={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }}
                size={18}
                tintColor={Closet.brassLight}
              />
              <Text style={styles.noticeText}>Set your city so outfits match the weather</Text>
            </Pressable>
          ) : null}

          {daily.status === 'loading' ? (
            <LitBox shelf>
              <HookLoader onIvory body="Muse is picking today’s look" style={styles.boardWait} />
            </LitBox>
          ) : daily.status === 'too_few_pieces' ? (
            <LitBox>
              <View style={styles.empty}>
                <EmptyHangers count={3} />
                <Text style={styles.emptyTitle}>Add a few more pieces</Text>
                <Text style={styles.emptyBody}>
                  Snap a top, a bottom and shoes so Muse can style your daily look.
                </Text>
                <ClosetButton
                  label="Add a piece"
                  kind="navy"
                  onPress={() => router.push('/add-piece')}
                  style={styles.emptyButton}
                />
              </View>
            </LitBox>
          ) : (
            <>
              {daily.status === 'error' ? (
                <View style={styles.notice}>
                  <View style={styles.flex}>
                    <Text style={styles.noticeTitle}>Couldn’t make today’s outfit</Text>
                    <Text style={styles.noticeText}>
                      {daily.yesterdayOutfit
                        ? 'Showing yesterday’s outfit for now.'
                        : daily.error || 'Check your connection and try again.'}
                    </Text>
                  </View>
                  <ClosetButton
                    label="Try again"
                    kind="line"
                    compact
                    onPress={() => {
                      void daily.refresh({ forceNew: true });
                    }}
                  />
                </View>
              ) : null}

              {activeOutfit ? (
                <>
                  {daily.planNotice ? (
                    <View style={styles.notice}>
                      <Text style={styles.noticeText}>{daily.planNotice}</Text>
                    </View>
                  ) : null}

                  {!activeOutfit.planned && daily.canRestorePlan ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={8}
                      onPress={() => {
                        void daily.restorePlan();
                      }}
                      style={styles.backToPlan}>
                      <Text style={styles.link}>
                        {dismissedWorn(activeOutfit) ? 'Back to what I’m wearing' : 'Back to my plan'}
                      </Text>
                    </Pressable>
                  ) : null}

                  <OccasionChips
                    selectedChipId={daily.selectedChip.id}
                    disabled={daily.changingOccasion || daily.shuffling}
                    fallbackMessage={daily.occasionFallbackMessage}
                    onSelect={(chip) => {
                      void daily.selectOccasion(chip);
                    }}
                  />

                  <OutfitBoard
                    pieces={activeOutfit.pieces}
                    height={370}
                    badge={badge}
                    badgeIcon={
                      activeOutfit.planned
                        ? { ios: 'calendar', android: 'event', web: 'event' }
                        : weatherIcon(daily.condition)
                    }
                  />

                  <Text style={styles.reason}>
                    {activeOutfit.planned && activeOutfit.planNote
                      ? activeOutfit.planNote
                      : activeOutfit.reasons.length
                        ? activeOutfit.reasons.join('. ')
                        : activeOutfit.reason}
                  </Text>

                  <View style={styles.actions}>
                    <View style={styles.actionRow}>
                      <ClosetButton
                        label={activeOutfit.worn ? 'Wearing it today' : 'Wear today'}
                        icon={activeOutfit.worn ? Icons.check : undefined}
                        disabled={daily.feedbackBusy}
                        onPress={() => {
                          void daily.wearToday();
                        }}
                        style={styles.flex}
                      />
                      <IconButton
                        icon={{ ios: 'shuffle', android: 'shuffle', web: 'shuffle' }}
                        label="Shuffle outfit"
                        size={54}
                        busy={daily.shuffling}
                        onPress={() => {
                          void daily.shuffle();
                        }}
                      />
                    </View>
                    <ClosetButton label="See it on me" kind="line" onPress={handleOpenSeeItOnMe} />
                  </View>

                  <View style={styles.pieces}>
                    <SectionTitle title="The pieces" />
                    {activeOutfit.pieces.map((piece) => {
                      const wornLabel = wornRecentlyLabel(piece, daily.wornDaysAgoById);
                      const note = piece.shopUnavailable ? 'No longer in the shop' : wornLabel;
                      return (
                        <Pressable
                          key={piece.id}
                          accessibilityRole="button"
                          accessibilityLabel={`${pieceSlotLabel(piece)}: ${piece.name}`}
                          onPress={() => handlePiecePress(piece)}
                          style={styles.piece}>
                          <PieceThumbnail piece={piece} />
                          <View style={styles.pieceWords}>
                            <Text style={styles.pieceName} numberOfLines={1}>
                              {upperFirst(piece.name)}
                            </Text>
                            <Text style={styles.pieceMeta} numberOfLines={1}>
                              {piece.source === 'closet' ? 'My closet' : piece.brandName || 'Closette Shop'}
                            </Text>
                            {note ? (
                              <Text style={styles.pieceNote} numberOfLines={1}>
                                {note}
                              </Text>
                            ) : null}
                          </View>
                          <Chip
                            label="Swap"
                            icon={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' }}
                            onPress={() => handleSwapPiece(piece)}
                          />
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.muse}>
                    <View style={styles.museHeading}>
                      <Hook size={22} />
                      <Text style={styles.museTitle}>Ask Muse about this look</Text>
                    </View>
                    <View style={styles.prompts}>
                      {QUICK_PROMPTS.map((item) => (
                        <Chip
                          key={item.label}
                          label={item.label}
                          onPress={() =>
                            openMuseChat({
                              prompt: item.prompt,
                              piece: 'piece' in item ? item.piece : undefined,
                              shop: item.shop,
                            })
                          }
                        />
                      ))}
                    </View>
                    <View style={styles.message}>
                      <TextInput
                        value={message}
                        onChangeText={setMessage}
                        placeholder="Message Muse…"
                        placeholderTextColor={Closet.muted}
                        keyboardAppearance="dark"
                        returnKeyType="send"
                        onSubmitEditing={handleSendCustomPrompt}
                        style={styles.messageInput}
                      />
                      <IconButton
                        icon={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
                        label="Send to Muse"
                        tone="brass"
                        size={36}
                        disabled={!message.trim()}
                        onPress={handleSendCustomPrompt}
                      />
                    </View>
                  </View>
                </>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ClosetGarmentSheet
        garment={selectedGarment}
        deleting={deleting}
        onClose={() => setSelectedGarment(null)}
        onDelete={() => {
          void handleDeleteGarment();
        }}
        onTryOn={
          selectedGarment
            ? () => {
                const id = selectedGarment.id;
                setSelectedGarment(null);
                router.push({ pathname: '/see-it-on-me', params: { garment: id } });
              }
            : undefined
        }
      />

      {user?.id ? (
        <PlacesManagerModal
          visible={placesOpen}
          userId={user.id}
          onClose={() => setPlacesOpen(false)}
          onActivePlace={() => {
            setPlacesOpen(false);
            void daily.refresh({ forceNew: false });
          }}
          onNoPlaces={() => void daily.refresh({ forceNew: false })}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  flex: { flex: 1 },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 48, gap: 20 },
  boardWait: { height: 410 },
  done: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  doneText: { ...Type.smallBold, color: Closet.olive },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.brass,
    backgroundColor: Closet.brassTint,
  },
  noticeTitle: { ...Type.label, color: Closet.ivory },
  noticeText: { flexShrink: 1, ...Type.small, color: Closet.brassLight },
  backToPlan: { alignSelf: 'center' },
  link: { ...Type.smallBold, color: Closet.brass },
  empty: { alignItems: 'center', gap: 6, paddingTop: 34, paddingBottom: 24 },
  emptyTitle: { ...Type.heading, color: Closet.ink, textAlign: 'center', marginTop: 20 },
  emptyBody: { ...Type.small, color: Closet.mutedInk, textAlign: 'center', paddingHorizontal: 28 },
  emptyButton: { alignSelf: 'stretch', marginTop: 18, marginHorizontal: 32 },
  reason: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  actions: { gap: 14 },
  actionRow: { flexDirection: 'row', gap: 12 },
  pieces: { gap: 12 },
  piece: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pieceThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: Closet.lining,
  },
  pieceLight: { position: 'absolute', top: 0, right: 0, left: 0, height: 14, ...Surface.light },
  pieceThumbImg: { width: '100%', height: '100%' },
  pieceWords: { flex: 1, gap: 1 },
  pieceName: { ...Type.label, color: Closet.ivory },
  pieceMeta: { ...Type.small, color: Closet.muted },
  pieceNote: { ...Type.tiny, color: Closet.brassLight },
  muse: { gap: 14, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  museHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  museTitle: { ...Type.headingSmall, color: Closet.ivory },
  prompts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  message: {
    height: 48,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Closet.night,
  },
  messageInput: { flex: 1, alignSelf: 'stretch', fontFamily: Typeface.body, fontSize: 15, color: Closet.ivory },
});
