import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { tryOnParams } from '@/features/calendar/outfits';
import { ClosetGarmentSheet } from '@/features/closet/components/ClosetGarmentSheet';
import { confirmAndDeleteItem } from '@/features/closet/deleteItem';
import type { ClosetGarment } from '@/features/closet/types';
import { PlacesManagerModal } from '@/features/muse/components/PlacesManagerModal';
import { formatWeatherCondition } from '@/features/weather/useTodayWeather';

import { OccasionChips } from '../components/OccasionChips';
import { OutfitCollage } from '../components/OutfitCollage';
import { consumeDailyUpdateNotice } from '../dailyStore';
import { wornRecentlyLabel } from '../recentOutfits';
import { pieceAccessoryPlace, pieceSlotLabel, type DailyOutfitPiece } from '../types';
import { useDailyOutfit } from '../useDailyOutfit';

const QUICK_PROMPTS = [
  { label: 'Make it dressier', prompt: 'Make this outfit dressier using my closet.', shop: false },
  { label: 'Something warmer', prompt: 'Make this outfit warmer for today’s weather.', shop: false },
  { label: 'Swap the shoes', prompt: 'Swap the shoes in this outfit for another pair from my closet.', shop: false, piece: 'shoes' },
  { label: 'Find it in the shop', prompt: 'Find pieces in the shop that elevate or complete this outfit.', shop: true },
] as const;

function formatTodayHeaderDate(): string {
  return new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function PieceThumbnail({ piece }: { piece: DailyOutfitPiece }) {
  const [failed, setFailed] = useState(false);
  if (!piece.imageUrl || failed) {
    return (
      <View style={styles.pieceThumb}>
        <SymbolView
          name={{ ios: 'tshirt.fill', android: 'checkroom', web: 'checkroom' }}
          size={20}
          tintColor={Colors.light.textSecondary}
        />
      </View>
    );
  }
  return (
    <View style={styles.pieceThumb}>
      <Image
        source={{ uri: piece.imageUrl }}
        style={styles.pieceThumbImg}
        contentFit="contain"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

function OutfitPageSkeleton() {
  return (
    <View style={styles.skeletonWrap}>
      <View style={styles.skeletonCollage} />
      <View style={styles.skeletonLineWide} />
      <View style={styles.skeletonLineShort} />
      <View style={styles.skeletonButtons}>
        <View style={styles.skeletonBtn} />
        <View style={styles.skeletonBtn} />
      </View>
      {[0, 1, 2, 3].map((idx) => (
        <View key={idx} style={styles.skeletonRow}>
          <View style={styles.skeletonThumb} />
          <View style={styles.skeletonRowCopy}>
            <View style={styles.skeletonLineMid} />
            <View style={styles.skeletonLineTiny} />
          </View>
        </View>
      ))}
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
  const weatherLine = (() => {
    const date = formatTodayHeaderDate();
    if (daily.placeName && daily.temperature != null) {
      return `${date} · ${daily.placeName} ${daily.temperature}°${conditionText ? `, ${conditionText}` : ''}`;
    }
    if (daily.placeName) return `${date} · ${daily.placeName}`;
    return date;
  })();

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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            style={styles.iconBtn}>
            <SymbolView
              name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
              size={20}
              tintColor={Colors.light.primary}
            />
          </Pressable>

          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Today&apos;s look</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {weatherLine}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activeOutfit?.saved ? 'Saved' : 'Save outfit'}
            disabled={!activeOutfit || daily.feedbackBusy}
            onPress={() => {
              void daily.toggleSave();
            }}
            style={[styles.iconBtn, activeOutfit?.saved && styles.iconBtnActive]}>
            <SymbolView
              name={{
                ios: activeOutfit?.saved ? 'bookmark.fill' : 'bookmark',
                android: activeOutfit?.saved ? 'bookmark' : 'bookmark_border',
                web: activeOutfit?.saved ? 'bookmark' : 'bookmark_border',
              }}
              size={18}
              tintColor={
                activeOutfit?.saved ? Colors.light.onPrimary : Colors.light.primary
              }
            />
          </Pressable>
        </View>

        {notice ? (
          <View style={styles.noticeBanner}>
            <SymbolView
              name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }}
              size={16}
              tintColor={Colors.light.onPrimary}
            />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}>
          {!daily.hasLocation && !daily.weatherOff && !daily.weatherLoading ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setPlacesOpen(true)}
              style={styles.cityPrompt}>
              <SymbolView
                name={{ ios: 'location', android: 'location_on', web: 'location_on' }}
                size={15}
                tintColor={Colors.light.primary}
              />
              <Text style={styles.cityPromptText}>
                Set your city for weather-matched outfits ›
              </Text>
            </Pressable>
          ) : null}

          {daily.status === 'loading' ? (
            <OutfitPageSkeleton />
          ) : daily.status === 'too_few_pieces' ? (
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>
                Add a few more pieces to get a daily outfit
              </Text>
              <Text style={styles.stateBody}>
                Snap a top, bottom, and shoes so Muse can style your daily look.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.navigate('/closet')}
                style={styles.primaryPill}>
                <Text style={styles.primaryPillText}>Add a piece</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {daily.status === 'error' ? (
                <View style={styles.errorBanner}>
                  <View style={styles.errorBannerCopy}>
                    <Text style={styles.errorTitle}>Couldn&apos;t make today&apos;s outfit</Text>
                    <Text style={styles.errorBody}>
                      {daily.yesterdayOutfit
                        ? "Showing yesterday's outfit for now."
                        : daily.error || 'Check your connection and try again.'}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void daily.refresh({ forceNew: true });
                    }}
                    style={styles.retryBtn}>
                    <Text style={styles.retryBtnText}>Try again</Text>
                  </Pressable>
                </View>
              ) : null}

              {activeOutfit ? (
                <>
                  {activeOutfit.isYesterdayFallback ? (
                    <View style={styles.yesterdayTag}>
                      <Text style={styles.yesterdayTagText}>Yesterday&apos;s outfit</Text>
                    </View>
                  ) : null}

                  {daily.planNotice ? (
                    <View style={styles.planNoticeBanner}>
                      <Text style={styles.planNoticeText}>{daily.planNotice}</Text>
                    </View>
                  ) : null}

                  {activeOutfit.planned ? (
                    <View style={styles.plannedBlock}>
                      <View style={styles.yesterdayTag}>
                        <Text style={styles.yesterdayTagText}>Planned for today</Text>
                      </View>
                      {activeOutfit.planNote ? (
                        <Text style={styles.planNoteText}>{activeOutfit.planNote}</Text>
                      ) : null}
                    </View>
                  ) : daily.canRestorePlan ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void daily.restorePlan();
                      }}
                      style={styles.backToPlanBtn}>
                      <Text style={styles.backToPlanText}>Back to my plan</Text>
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

                  <OutfitCollage pieces={activeOutfit.pieces} size="full" />

                  <Text style={styles.reasonText}>
                    {activeOutfit.reasons.length
                      ? activeOutfit.reasons.join(' ')
                      : activeOutfit.reason}
                  </Text>

                  <View style={styles.actionRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={daily.feedbackBusy}
                      onPress={() => {
                        void daily.wearToday();
                      }}
                      style={[
                        styles.actionPrimary,
                        activeOutfit.worn && styles.actionPrimaryDone,
                      ]}>
                      <Text style={styles.actionPrimaryText}>
                        {activeOutfit.worn ? 'Wearing today ✓' : 'Wear today'}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      onPress={handleOpenSeeItOnMe}
                      style={styles.actionSecondary}>
                      <Text style={styles.actionSecondaryText}>See it on me</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Shuffle outfit"
                      disabled={daily.shuffling}
                      onPress={() => {
                        void daily.shuffle();
                      }}
                      style={styles.actionIconBtn}>
                      {daily.shuffling ? (
                        <ActivityIndicator size="small" color={Colors.light.primary} />
                      ) : (
                        <SymbolView
                          name={{ ios: 'shuffle', android: 'shuffle', web: 'shuffle' }}
                          size={18}
                          tintColor={Colors.light.primary}
                        />
                      )}
                    </Pressable>
                  </View>

                  <Text style={styles.sectionTitle}>The pieces</Text>
                  <View style={styles.piecesCard}>
                    {activeOutfit.pieces.map((piece, idx) => {
                      const wornLabel = wornRecentlyLabel(piece, daily.wornDaysAgoById);
                      return (
                        <Pressable
                          key={piece.id}
                          accessibilityRole="button"
                          onPress={() => handlePiecePress(piece)}
                          style={[
                            styles.pieceRow,
                            idx < activeOutfit.pieces.length - 1 && styles.pieceRowBorder,
                          ]}>
                          <PieceThumbnail piece={piece} />
                          <View style={styles.pieceInfo}>
                            <Text style={styles.pieceName} numberOfLines={1}>
                              {piece.name}
                            </Text>
                            <Text style={styles.pieceMeta} numberOfLines={1}>
                              {pieceSlotLabel(piece)} ·{' '}
                              {piece.source === 'closet'
                                ? 'My closet'
                                : piece.brandName || 'Closette Shop'}
                            </Text>
                            {piece.shopUnavailable ? (
                              <Text style={styles.pieceMutedNote}>No longer in the shop</Text>
                            ) : null}
                            {wornLabel ? (
                              <Text style={styles.pieceMutedNote}>{wornLabel}</Text>
                            ) : null}
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Swap ${piece.name}`}
                            onPress={(event) => {
                              event.stopPropagation();
                              handleSwapPiece(piece);
                            }}
                            style={styles.swapBtn}>
                            <Text style={styles.swapBtnText}>Swap</Text>
                          </Pressable>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={styles.museCard}>
                    <Text style={styles.sectionTitle}>Ask Muse about this look</Text>
                    <Text style={styles.museSub}>
                      Swap a piece or change the vibe. Muse already knows this outfit and today&apos;s weather.
                    </Text>

                    <View style={styles.promptChips}>
                      {QUICK_PROMPTS.map((item) => (
                        <Pressable
                          key={item.label}
                          accessibilityRole="button"
                          onPress={() =>
                            openMuseChat({
                              prompt: item.prompt,
                              piece: 'piece' in item ? item.piece : undefined,
                              shop: item.shop,
                            })
                          }
                          style={styles.promptChip}>
                          <Text style={styles.promptChipText}>{item.label}</Text>
                        </Pressable>
                      ))}
                    </View>

                    <View style={styles.inputRow}>
                      <TextInput
                        value={message}
                        onChangeText={setMessage}
                        placeholder="Message Muse…"
                        placeholderTextColor={Colors.light.textSecondary}
                        returnKeyType="send"
                        onSubmitEditing={handleSendCustomPrompt}
                        style={styles.input}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send to Muse"
                        disabled={!message.trim()}
                        onPress={handleSendCustomPrompt}
                        style={[
                          styles.sendBtn,
                          !message.trim() && styles.sendBtnDisabled,
                        ]}>
                        <SymbolView
                          name={{ ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' }}
                          size={18}
                          tintColor={Colors.light.onPrimary}
                        />
                      </Pressable>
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
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.canvas,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: PageGutter,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: {
    backgroundColor: Colors.light.primary,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 19,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
  },
  headerSub: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  noticeBanner: {
    marginHorizontal: PageGutter,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: Colors.light.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  content: {
    paddingHorizontal: PageGutter,
    paddingBottom: 40,
    gap: 16,
  },
  cityPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  cityPromptText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  yesterdayTag: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.light.sand,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  yesterdayTagText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
  },
  plannedBlock: {
    gap: 6,
  },
  planNoteText: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  planNoticeBanner: {
    backgroundColor: Colors.light.sand,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  planNoticeText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  backToPlanBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  backToPlanText: {
    fontSize: 13,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  pieceMutedNote: {
    fontSize: 12,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  reasonText: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Typeface.body,
    color: Colors.light.text,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionPrimary: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPrimaryDone: {
    backgroundColor: Colors.light.slate,
  },
  actionPrimaryText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  actionSecondary: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSecondaryText: {
    color: Colors.light.primary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  actionIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 19,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
    marginTop: 4,
  },
  piecesCard: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 26,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  pieceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  pieceRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  pieceThumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  pieceThumbImg: {
    width: '100%',
    height: '100%',
  },
  pieceInfo: {
    flex: 1,
  },
  pieceName: {
    fontSize: 15,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  pieceMeta: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  swapBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  swapBtnText: {
    fontSize: 13,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  museCard: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 26,
    padding: 18,
    gap: 12,
  },
  museSub: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
  promptChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  promptChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  promptChipText: {
    fontSize: 13,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  input: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 16,
    backgroundColor: Colors.light.canvas,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.text,
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  stateCard: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  stateTitle: {
    fontSize: 19,
    fontFamily: Typeface.display,
    color: Colors.light.primary,
    textAlign: 'center',
  },
  stateBody: {
    fontSize: 14,
    lineHeight: 21,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    textAlign: 'center',
  },
  primaryPill: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: Colors.light.primary,
    marginTop: 4,
  },
  primaryPillText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
  },
  errorBanner: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 22,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  errorBannerCopy: {
    flex: 1,
  },
  errorTitle: {
    fontSize: 15,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  errorBody: {
    fontSize: 13,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: Colors.light.primary,
  },
  retryBtnText: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
  },
  skeletonWrap: {
    gap: 14,
  },
  skeletonCollage: {
    width: '100%',
    height: 320,
    borderRadius: 28,
    backgroundColor: Colors.light.backgroundElement,
  },
  skeletonLineWide: {
    width: '90%',
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.light.backgroundElement,
  },
  skeletonLineShort: {
    width: '55%',
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.light.backgroundElement,
  },
  skeletonButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  skeletonBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
  },
  skeletonThumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.light.canvas,
  },
  skeletonRowCopy: {
    flex: 1,
    gap: 8,
  },
  skeletonLineMid: {
    width: '60%',
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.light.canvas,
  },
  skeletonLineTiny: {
    width: '38%',
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.light.canvas,
  },
});
