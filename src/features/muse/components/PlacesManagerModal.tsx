import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, HookLoader, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import { resolveAutoPlace } from '@/features/muse/services/autoLocation';
import {
  createUserPlace,
  deleteUserPlace,
  ensureDetectedPlace,
  forgetHomePlace,
  listUserPlaces,
  placeChipLabel,
  setActivePlace,
  updateUserPlace,
  type UserPlace,
} from '@/features/muse/services/userPlaces';

import {
  PlaceEditorModal,
  type PlaceEditorSave,
} from './PlaceEditorModal';

type Props = {
  visible: boolean;
  userId: string;
  onClose: () => void;
  /** Called after activate / create / edit / detect so parent can refresh weather. */
  onActivePlace: (place: UserPlace) => void;
  /** The last place was deleted. */
  onNoPlaces: () => void;
};

export function PlacesManagerModal({
  visible,
  userId,
  onClose,
  onActivePlace,
  onNoPlaces,
}: Props) {
  const insets = useSafeAreaInsets();
  const [places, setPlaces] = useState<UserPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<UserPlace | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setPlaces(await listUserPlaces(userId));
    } catch (error) {
      Alert.alert('Places', authErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (visible) void reload();
  }, [visible, reload]);

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (place: UserPlace) => {
    setEditing(place);
    setEditorOpen(true);
  };

  const handleSave = async (input: PlaceEditorSave) => {
    try {
      setEditorOpen(false);
      if (editing) {
        const updated = await updateUserPlace({
          userId,
          placeId: editing.id,
          name: input.name,
          notes: input.notes || null,
          latitude: input.latitude,
          longitude: input.longitude,
        });
        await reload();
        if (updated.is_active) onActivePlace(updated);
      } else {
        const created = await createUserPlace({
          userId,
          name: input.name,
          notes: input.notes || null,
          latitude: input.latitude,
          longitude: input.longitude,
          makeActive: true,
        });
        await reload();
        onActivePlace(created);
      }
    } catch (error) {
      Alert.alert('Places', authErrorMessage(error));
    }
  };

  const activate = async (place: UserPlace) => {
    setBusyId(place.id);
    try {
      const next = await setActivePlace(userId, place.id);
      await reload();
      onActivePlace(next);
    } catch (error) {
      Alert.alert('Places', authErrorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const remove = (place: UserPlace) => {
    Alert.alert(
      'Delete place?',
      `Remove ${placeChipLabel(place)} from your saved places.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setBusyId(place.id);
              try {
                const wasActive = place.is_active;
                await deleteUserPlace(userId, place.id);
                const next = await listUserPlaces(userId);
                setPlaces(next);
                if (wasActive && next[0]) {
                  const activated = await setActivePlace(userId, next[0].id);
                  onActivePlace(activated);
                  setPlaces(await listUserPlaces(userId));
                } else if (!next.length) {
                  await forgetHomePlace(userId);
                  onNoPlaces();
                }
              } catch (error) {
                Alert.alert('Places', authErrorMessage(error));
              } finally {
                setBusyId(null);
              }
            })();
          },
        },
      ],
    );
  };

  const useMyLocation = () => {
    void (async () => {
      setLoading(true);
      try {
        const auto = await resolveAutoPlace(null);
        if (!auto?.label) {
          Alert.alert('Places', 'Could not detect your location.');
          return;
        }
        const place =
          auto.latitude && auto.longitude
            ? await ensureDetectedPlace({
                userId,
                label: auto.label,
                latitude: auto.latitude,
                longitude: auto.longitude,
              })
            : await createUserPlace({
                userId,
                name: auto.label,
                makeActive: true,
              });
        await reload();
        onActivePlace(place);
      } catch (error) {
        Alert.alert('Places', authErrorMessage(error));
      } finally {
        setLoading(false);
      }
    })();
  };

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={onClose}>
        <View style={[styles.room, { paddingTop: insets.top }]}>
          <TopBar title="My places" onBack={onClose} />
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            <Text style={styles.intro}>
              Save spots you care about. Pick one and Muse dresses you for that weather.
            </Text>
            {loading && places.length === 0 ? <HookLoader style={styles.wait} /> : null}
            {!loading && places.length === 0 ? (
              <Text style={styles.empty}>No saved places yet. Add one, or use your location.</Text>
            ) : null}
            {places.map((place) => (
              <Pressable
                key={place.id}
                accessibilityRole="button"
                accessibilityLabel={`${placeChipLabel(place)}${place.is_active ? ', active' : ''}`}
                accessibilityState={{ selected: place.is_active }}
                disabled={busyId === place.id}
                onPress={() => void activate(place)}
                style={[styles.card, place.is_active && styles.cardActive, busyId === place.id && styles.busy]}>
                <SymbolView
                  name={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }}
                  size={24}
                  tintColor={place.is_active ? Closet.brassLight : Closet.muted}
                />
                <View style={styles.words}>
                  <Text style={styles.name} numberOfLines={1}>
                    {placeChipLabel(place)}
                  </Text>
                  {place.is_active || place.notes ? (
                    <Text style={styles.notes} numberOfLines={2}>
                      {place.notes || 'Muse is using this one'}
                    </Text>
                  ) : null}
                </View>
                {place.is_active ? <Text style={styles.active}>Active</Text> : null}
                <Pressable accessibilityRole="button" hitSlop={8} onPress={() => openEdit(place)}>
                  <Text style={styles.edit}>Edit</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${placeChipLabel(place)}`}
                  hitSlop={8}
                  onPress={() => remove(place)}>
                  <SymbolView
                    name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                    size={18}
                    tintColor={Closet.muted}
                  />
                </Pressable>
              </Pressable>
            ))}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
            <ClosetButton label="Add place" onPress={openCreate} />
            <ClosetButton
              label="Use my location now"
              kind="line"
              busy={loading && places.length > 0}
              onPress={useMyLocation}
            />
          </View>
        </View>
      </Modal>

      <PlaceEditorModal
        visible={editorOpen}
        place={editing}
        onClose={() => setEditorOpen(false)}
        onSave={(input) => void handleSave(input)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  list: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 20, gap: 12 },
  intro: { ...Type.body, color: Closet.muted, marginBottom: 6 },
  wait: { height: 160 },
  empty: { ...Type.body, color: Closet.ivory, paddingVertical: 24, textAlign: 'center' },
  card: {
    minHeight: 72,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  cardActive: { backgroundColor: Closet.panel, borderWidth: 1.5, borderColor: Closet.brass },
  busy: { opacity: 0.6 },
  words: { flex: 1, gap: 1 },
  name: { ...Type.label, color: Closet.ivory },
  notes: { ...Type.small, color: Closet.muted },
  active: { ...Type.smallBold, color: Closet.brass },
  edit: { ...Type.smallBold, color: Closet.muted },
  footer: { paddingHorizontal: PageGutter, paddingTop: 10, gap: 12 },
});
