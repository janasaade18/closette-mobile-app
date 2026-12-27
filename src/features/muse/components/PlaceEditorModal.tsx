import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MapView, { Marker } from './PlaceMap';
import * as Location from 'expo-location';

import { ClosetButton, ClosetField, HookLoader, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import type { UserPlace } from '@/features/muse/services/userPlaces';

export type PlaceEditorSave = {
  name: string;
  notes: string;
  latitude: number;
  longitude: number;
};

type Props = {
  visible: boolean;
  place?: UserPlace | null;
  onClose: () => void;
  onSave: (input: PlaceEditorSave) => void;
};

const DEFAULT_DELTA = 0.02;

async function detectMapCenter(): Promise<{
  latitude: number;
  longitude: number;
} | null> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    let status = current.status;
    if (status !== Location.PermissionStatus.GRANTED) {
      const asked = await Location.requestForegroundPermissionsAsync();
      status = asked.status;
    }
    if (status === Location.PermissionStatus.GRANTED) {
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    }
  } catch {
    // fall through to IP
  }

  try {
    const res = await fetch('https://ipwho.is/');
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      latitude?: number;
      longitude?: number;
    };
    if (
      json.success === false ||
      typeof json.latitude !== 'number' ||
      typeof json.longitude !== 'number'
    ) {
      return null;
    }
    return { latitude: json.latitude, longitude: json.longitude };
  } catch {
    return null;
  }
}

export function PlaceEditorModal({
  visible,
  place = null,
  onClose,
  onSave,
}: Props) {
  const insets = useSafeAreaInsets();
  const editing = Boolean(place);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;

    if (place) {
      setName(place.nickname || place.label || place.query_name || '');
      setNotes(place.notes ?? '');
      if (
        place.latitude != null &&
        place.longitude != null &&
        !(place.latitude === 0 && place.longitude === 0)
      ) {
        setPin({ latitude: place.latitude, longitude: place.longitude });
        return;
      }
    } else {
      setName('');
      setNotes('');
      setPin(null);
    }

    setLocating(true);
    void detectMapCenter().then((center) => {
      if (cancelled) return;
      setPin(center);
      setLocating(false);
    });

    return () => {
      cancelled = true;
    };
  }, [visible, place]);

  const [mapKey, setMapKey] = useState(0);

  const centerOnMe = () => {
    setLocating(true);
    void detectMapCenter().then((center) => {
      if (center) {
        setPin(center);
        setMapKey((value) => value + 1);
      }
      setLocating(false);
    });
  };

  const canSave = Boolean(name.trim() && pin);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.room, { paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TopBar title={editing ? 'Edit place' : 'Add a place'} onBack={onClose} close />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}>
          <ClosetField
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder="Office, ski cabin, Teta’s house"
            autoFocus={!editing}
          />

          <View style={styles.mapField}>
            <View style={styles.mapHeader}>
              <Text style={styles.label}>Pin on map</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={centerOnMe}>
                <Text style={styles.link}>Use my location</Text>
              </Pressable>
            </View>
            <View style={styles.mapWrap}>
              {locating && !pin ? (
                <HookLoader onIvory body="Finding your area…" style={styles.map} />
              ) : pin && Platform.OS !== 'web' ? (
                <MapView
                  key={mapKey}
                  style={styles.map}
                  initialRegion={{
                    latitude: pin.latitude,
                    longitude: pin.longitude,
                    latitudeDelta: DEFAULT_DELTA,
                    longitudeDelta: DEFAULT_DELTA,
                  }}
                  onPress={(event) => {
                    const { latitude, longitude } = event.nativeEvent.coordinate;
                    setPin({ latitude, longitude });
                  }}>
                  <Marker
                    coordinate={pin}
                    draggable
                    onDragEnd={(event) => {
                      const { latitude, longitude } = event.nativeEvent.coordinate;
                      setPin({ latitude, longitude });
                    }}
                  />
                </MapView>
              ) : (
                <View style={[styles.map, styles.mapEmpty]}>
                  <Text style={styles.mapHint}>
                    {pin
                      ? 'The map only works on the phone. “Use my location” sets the pin here.'
                      : 'Couldn’t find where you are. Try “Use my location”.'}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.caption}>Tap the map or drag the pin to set the spot.</Text>
          </View>

          <ClosetField
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Cold at night"
          />
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <ClosetButton
            label={editing ? 'Save changes' : 'Save and use'}
            disabled={!canSave}
            onPress={() => {
              if (!pin || !name.trim()) return;
              onSave({
                name: name.trim(),
                notes: notes.trim(),
                latitude: pin.latitude,
                longitude: pin.longitude,
              });
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 20, gap: 20 },
  mapField: { gap: 7 },
  mapHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { ...Type.smallBold, color: Closet.muted },
  link: { ...Type.smallBold, color: Closet.brass },
  mapWrap: { height: 300, borderRadius: 18, overflow: 'hidden', backgroundColor: Closet.linen },
  map: { flex: 1 },
  mapEmpty: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  mapHint: { ...Type.small, color: Closet.mutedInk, textAlign: 'center' },
  caption: { ...Type.small, color: Closet.muted },
  footer: { paddingHorizontal: PageGutter, paddingTop: 10 },
});
