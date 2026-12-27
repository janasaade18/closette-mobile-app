import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BrassSwitch,
  ClosetButton,
  HookLoader,
  IconButton,
  TopBar,
  type ClosetIcon,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';

import { SizeBoard } from '../components/SizeBoard';
import { StrokePath } from '../components/StrokePath';
import { openCutout, previewCutout, previewOnOutfit, saveCutout, type OpenCutout } from '../services/cutoutApi';
import {
  BRUSHES,
  FIT,
  addPoint,
  brushShare,
  fitInside,
  pinch,
  sameStrokes,
  toPicture,
  waitingStrokes,
  type Camera,
  type CutoutStroke,
  type Point,
  type Size,
} from '../utils/strokes';
import { MAX_SIZE, MIN_SIZE, SIZE_STEP, tidySize } from '../utils/zoom';

const LOUPE = 116;
const LOUPE_BORDER = 2;
const LOUPE_INSIDE = LOUPE - 2 * LOUPE_BORDER;
const LOUPE_ZOOM = 2;

const icons = {
  undo: { ios: 'arrow.uturn.backward', android: 'undo', web: 'undo' },
  redo: { ios: 'arrow.uturn.forward', android: 'redo', web: 'redo' },
  erase: { ios: 'eraser', android: 'ink_eraser', web: 'ink_eraser' },
  keep: { ios: 'paintbrush.pointed', android: 'brush', web: 'brush' },
  size: { ios: 'arrow.up.left.and.arrow.down.right', android: 'open_in_full', web: 'open_in_full' },
  smaller: { ios: 'minus', android: 'remove', web: 'remove' },
  larger: { ios: 'plus', android: 'add', web: 'add' },
  fit: { ios: 'arrow.down.right.and.arrow.up.left', android: 'zoom_out_map', web: 'zoom_out_map' },
} as const satisfies Record<string, ClosetIcon>;

type Shown = { cutout: string; strokes: CutoutStroke[] };

const NONE: CutoutStroke[] = [];

export default function FixCutoutScreen({ garmentId, onDone }: { garmentId: string; onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const [opened, setOpened] = useState<OpenCutout | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [frame, setFrame] = useState<Size>({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>(FIT);

  const [mode, setMode] = useState<CutoutStroke['mode']>('erase');
  /** Choosing the size instead of painting. */
  const [sizing, setSizing] = useState(false);
  const [size, setSize] = useState(1);
  const [onOutfit, setOnOutfit] = useState<Shown | null>(null);
  const [brush, setBrush] = useState<number>(BRUSHES[2]);
  const [smart, setSmart] = useState(true);

  /** Every version since opening. `at` is the one on screen; later ones are for redo. */
  const [history, setHistory] = useState<CutoutStroke[][]>([NONE]);
  const [at, setAt] = useState(0);
  const strokes = history[at] ?? NONE;
  const [shown, setShown] = useState<Shown | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [live, setLive] = useState<{ stroke: CutoutStroke; finger: Point } | null>(null);

  const load = useCallback(async () => {
    setOpenError(null);
    try {
      const next = await openCutout(garmentId);
      // The strokes from last time are the start here; undo doesn't go past them,
      // "Back to automatic" does.
      setHistory([next.strokes]);
      setAt(0);
      setShown({ cutout: next.cutout, strokes: next.strokes });
      setSize(next.zoom ?? 1);
      setOpened(next);
    } catch (error) {
      setOpenError(error instanceof Error ? error.message : 'Try again in a moment.');
    }
  }, [garmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  // ------------------------------------------------ drawing on the server

  /** Pictures already made, so undo and redo are instant. */
  const made = useRef(new WeakMap<CutoutStroke[], string>());
  const wanted = useRef<CutoutStroke[]>(strokes);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** One request at a time. Strokes made meanwhile go together in the next one. */
  const redraw = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      for (;;) {
        const target = wanted.current;
        const ready = made.current.get(target);
        const cutout = ready ?? (await previewCutout(garmentId, target)).cutout;
        if (!mounted.current) return;
        made.current.set(target, cutout);
        setDrawError(null);
        setShown({ cutout, strokes: target });
        if (wanted.current === target) return;
      }
    } catch (error) {
      if (mounted.current) {
        setDrawError(error instanceof Error ? error.message : 'That stroke could not be drawn.');
      }
    } finally {
      busy.current = false;
    }
  }, [garmentId]);

  useEffect(() => {
    if (!opened) return;
    if (!made.current.has(opened.strokes)) made.current.set(opened.strokes, opened.cutout);
    wanted.current = strokes;
    void redraw();
  }, [opened, strokes, redraw]);

  /** The piece as it will be saved, for the outfit it is tried on. */
  const loadOnOutfit = useCallback(
    async (target: CutoutStroke[]) => {
      setDrawError(null);
      try {
        const { cutout } = await previewOnOutfit(garmentId, target);
        if (mounted.current && wanted.current === target) setOnOutfit({ cutout, strokes: target });
      } catch (error) {
        if (mounted.current) {
          setDrawError(error instanceof Error ? error.message : 'The outfit could not be shown.');
        }
      }
    },
    [garmentId],
  );

  const startSizing = () => {
    setSizing(true);
    if (onOutfit?.strokes !== strokes) void loadOnOutfit(strokes);
  };

  const paint = (next: CutoutStroke['mode']) => {
    setSizing(false);
    setMode(next);
  };

  const change = (next: CutoutStroke[]) => {
    setHistory((versions) => [...versions.slice(0, at + 1), next]);
    setAt(at + 1);
  };

  // ------------------------------------------------ fingers

  const drawn = opened ? fitInside(opened, frame) : { width: 0, height: 0 };
  const touch = useRef<{
    kind: 'draw' | 'pinch' | 'done';
    origin: Point;
    stroke?: CutoutStroke;
    from?: [Point, Point];
    camera?: Camera;
  } | null>(null);

  const fingers = (event: GestureResponderEvent, origin: Point): Point[] =>
    event.nativeEvent.touches.map((finger) => ({ x: finger.pageX - origin.x, y: finger.pageY - origin.y }));

  const touchStart = (event: GestureResponderEvent) => {
    const { pageX, pageY, locationX, locationY, touches } = event.nativeEvent;
    const origin = { x: pageX - locationX, y: pageY - locationY };
    if (touches.length > 1) {
      startPinch(event, origin);
      return;
    }
    const finger = { x: locationX, y: locationY };
    const stroke: CutoutStroke = {
      mode,
      size: brushShare(brush, drawn, camera),
      smart,
      points: [toPicture(finger, frame, drawn, camera)],
    };
    touch.current = { kind: 'draw', origin, stroke };
    setLive({ stroke, finger });
  };

  const startPinch = (event: GestureResponderEvent, origin: Point) => {
    const [a, b] = fingers(event, origin);
    if (!a || !b) return;
    // The first finger had started a stroke: that was the start of a pinch.
    setLive(null);
    touch.current = { kind: 'pinch', origin, from: [a, b], camera };
  };

  const touchMove = (event: GestureResponderEvent) => {
    const now = touch.current;
    if (!now || now.kind === 'done') return;
    const places = fingers(event, now.origin);
    if (places.length > 1) {
      if (now.kind !== 'pinch') {
        startPinch(event, now.origin);
      } else if (now.from && now.camera) {
        setCamera(pinch(now.camera, now.from, [places[0], places[1]], frame, drawn));
      }
      return;
    }
    if (now.kind === 'pinch') {
      // One finger left the screen. The other one must not start painting.
      now.kind = 'done';
      return;
    }
    if (!now.stroke || !places[0]) return;
    const points = addPoint(now.stroke.points, toPicture(places[0], frame, drawn, camera), drawn, camera, brush);
    now.stroke = points === now.stroke.points ? now.stroke : { ...now.stroke, points };
    setLive({ stroke: now.stroke, finger: places[0] });
  };

  const touchEnd = () => {
    const now = touch.current;
    touch.current = null;
    setLive(null);
    if (now?.kind === 'draw' && now.stroke) change([...strokes, now.stroke]);
  };

  const touchCancelled = () => {
    touch.current = null;
    setLive(null);
  };

  // ------------------------------------------------ leaving and saving

  const changed =
    Boolean(opened) && (!sameStrokes(strokes, opened?.strokes ?? NONE) || size !== (opened?.zoom ?? 1));

  const leave = () => {
    if (saving) return;
    if (!changed) {
      onDone();
      return;
    }
    Alert.alert('Leave without saving?', 'Your changes to this cutout will be lost.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onDone },
    ]);
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveRef.current();
      return true;
    });
    return () => back.remove();
  }, []);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveCutout(garmentId, strokes, size);
      onDone();
    } catch (error) {
      Alert.alert('Could not save the cutout', error instanceof Error ? error.message : 'Try again in a moment.');
      setSaving(false);
    }
  };

  // ------------------------------------------------ screen

  const canReset = sizing ? size !== 1 : strokes.length > 0;
  const waiting = shown ? waitingStrokes(strokes, shown.strokes) : NONE;
  const place = {
    position: 'absolute' as const,
    left: (frame.width - drawn.width) / 2,
    top: (frame.height - drawn.height) / 2,
    width: drawn.width,
    height: drawn.height,
  };
  const picture = (
    <>
      {opened?.photo ? (
        <Image
          source={{ uri: opened.photo }}
          style={[StyleSheet.absoluteFill, { opacity: mode === 'keep' ? 0.35 : 0 }]}
          contentFit="fill"
        />
      ) : null}
      {shown ? <Image source={{ uri: shown.cutout }} style={StyleSheet.absoluteFill} contentFit="fill" /> : null}
      {waiting.map((stroke, index) => (
        <StrokePath key={index} stroke={stroke} drawn={drawn} />
      ))}
      {live ? <StrokePath stroke={live.stroke} drawn={drawn} /> : null}
    </>
  );

  // One line each, or the picture would jump when switching.
  const hint = sizing
    ? 'Pinch, or use the buttons. It shows like this on every outfit.'
    : mode === 'erase'
      ? 'Paint over what shouldn’t be there.'
      : opened && !opened.photo
        ? 'Only parts you erased can come back.'
        : 'Paint over what’s missing.';

  return (
    <View style={[styles.room, { paddingTop: Math.max(insets.top, 24) }]}>
      <TopBar
        title="Fix cutout"
        onBack={leave}
        close
        right={
          <>
            <IconButton
              icon={icons.undo}
              label="Undo"
              disabled={at === 0 || saving || sizing}
              onPress={() => setAt(Math.max(0, at - 1))}
            />
            <IconButton
              icon={icons.redo}
              label="Redo"
              disabled={at >= history.length - 1 || saving || sizing}
              onPress={() => setAt(Math.min(history.length - 1, at + 1))}
            />
          </>
        }
      />

      <View style={styles.board}>
        {openError ? (
          <View style={styles.middle}>
            <Text style={styles.problemTitle}>Could not open this cutout</Text>
            <Text style={styles.problemText}>{openError}</Text>
            <ClosetButton label="Try again" kind="navy" compact onPress={() => void load()} />
          </View>
        ) : sizing ? (
          <SizeBoard
            garmentId={garmentId}
            cutout={onOutfit?.strokes === strokes ? onOutfit.cutout : null}
            size={size}
            onSize={setSize}
          />
        ) : (
          <View
            accessible
            accessibilityLabel="Cutout. Paint with one finger, zoom with two."
            style={styles.canvas}
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setFrame({ width, height });
            }}
            onStartShouldSetResponder={() => Boolean(opened) && !saving}
            onMoveShouldSetResponder={() => Boolean(opened) && !saving}
            onResponderTerminationRequest={() => false}
            onResponderGrant={touchStart}
            onResponderMove={touchMove}
            onResponderRelease={touchEnd}
            onResponderTerminate={touchCancelled}>
            {opened && frame.width > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  place,
                  { transform: [{ translateX: camera.x }, { translateY: camera.y }, { scale: camera.scale }] },
                ]}>
                {picture}
              </View>
            ) : (
              <HookLoader onIvory title="Opening the cutout…" style={styles.middle} />
            )}
            {live ? (
              <Loupe finger={live.finger} frame={frame} place={place} camera={camera}>
                {picture}
              </Loupe>
            ) : null}
          </View>
        )}
        {camera.scale > 1.01 && !live && !sizing ? (
          <View style={styles.fit}>
            <IconButton icon={icons.fit} label="Show the whole piece" tone="linen" onPress={() => setCamera(FIT)} />
          </View>
        ) : null}
      </View>

      <View style={[styles.tools, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
        <View style={styles.modes}>
          <ModeButton icon={icons.erase} label="Erase" on={!sizing && mode === 'erase'} onPress={() => paint('erase')} />
          <ModeButton icon={icons.keep} label="Bring back" on={!sizing && mode === 'keep'} onPress={() => paint('keep')} />
          <ModeButton icon={icons.size} label="Size" on={sizing} disabled={!opened} onPress={startSizing} />
        </View>
        {drawError ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void (sizing ? loadOnOutfit(strokes) : redraw())}>
            <Text style={styles.error}>
              {drawError} <Text style={styles.link}>Try again</Text>
            </Text>
          </Pressable>
        ) : (
          <Text style={styles.hint}>{hint}</Text>
        )}

        {sizing ? (
          <View style={styles.sizes}>
            <IconButton
              icon={icons.smaller}
              label="Smaller"
              size={54}
              disabled={size <= MIN_SIZE || saving}
              onPress={() => setSize((current) => tidySize(current - SIZE_STEP))}
            />
            <Text style={styles.percent} accessibilityLiveRegion="polite">
              {Math.round(size * 100)}%
            </Text>
            <IconButton
              icon={icons.larger}
              label="Larger"
              size={54}
              disabled={size >= MAX_SIZE || saving}
              onPress={() => setSize((current) => tidySize(current + SIZE_STEP))}
            />
          </View>
        ) : (
          <>
            <View style={styles.row}>
              <Text style={styles.label}>Brush</Text>
              <View style={styles.brushes}>
                {BRUSHES.map((size, index) => (
                  <Pressable
                    key={size}
                    accessibilityRole="button"
                    accessibilityLabel={`Brush size ${index + 1} of ${BRUSHES.length}`}
                    accessibilityState={{ selected: brush === size }}
                    onPress={() => setBrush(size)}
                    style={[styles.brush, brush === size && styles.brushOn]}>
                    <View style={[styles.dot, { width: 6 + index * 5, height: 6 + index * 5, borderRadius: 14 }]} />
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.words}>
                <Text style={styles.label}>Smart edges</Text>
                <Text style={styles.small}>
                  {smart ? 'The brush finds the edge for you.' : 'Changes exactly what you paint.'}
                </Text>
              </View>
              <BrassSwitch label="Smart edges" value={smart} onValueChange={setSmart} />
            </View>
          </>
        )}

        <ClosetButton
          label="Save cutout"
          busy={saving}
          // Also with nothing new: saving again redraws a cutout saved by an older version.
          disabled={!opened || saving}
          onPress={() => void save()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !canReset || saving }}
          disabled={!canReset || saving}
          hitSlop={8}
          style={[styles.reset, !canReset && styles.off]}
          onPress={() => (sizing ? setSize(1) : change([]))}>
          <Text style={styles.link}>{sizing ? 'Back to normal size' : 'Back to automatic'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** What is under the finger, twice as large, in the corner away from it. */
function Loupe({
  finger,
  frame,
  place,
  camera,
  children,
}: {
  finger: Point;
  frame: Size;
  place: { left: number; top: number; width: number; height: number };
  camera: Camera;
  children: ReactNode;
}) {
  const nearLeft = finger.x < frame.width / 2;
  const scale = camera.scale * LOUPE_ZOOM;
  const [x, y] = toPicture(finger, frame, place, camera);
  return (
    <View pointerEvents="none" style={[styles.loupe, nearLeft ? { right: 12 } : { left: 12 }]}>
      <View
        style={{
          position: 'absolute',
          left: (LOUPE_INSIDE - place.width) / 2,
          top: (LOUPE_INSIDE - place.height) / 2,
          width: place.width,
          height: place.height,
          transform: [
            { translateX: -(x - 0.5) * place.width * scale },
            { translateY: -(y - 0.5) * place.height * scale },
            { scale },
          ],
        }}>
        {children}
      </View>
      <View style={styles.cross} />
    </View>
  );
}

function ModeButton({
  icon,
  label,
  on,
  disabled = false,
  onPress,
}: {
  icon: ClosetIcon;
  label: string;
  on: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const color = on ? Closet.ink : Closet.ivory;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.mode, on && styles.modeOn]}>
      <SymbolView name={icon} size={18} tintColor={color} />
      <Text style={[Type.smallBold, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  board: { flex: 1, marginHorizontal: 12, borderRadius: 18, overflow: 'hidden', backgroundColor: Closet.lining },
  canvas: { flex: 1, overflow: 'hidden' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  problemTitle: { ...Type.label, color: Closet.ink, textAlign: 'center' },
  problemText: { ...Type.small, color: Closet.mutedInk, textAlign: 'center' },
  fit: { position: 'absolute', right: 12, bottom: 12 },
  loupe: {
    position: 'absolute',
    top: 12,
    width: LOUPE,
    height: LOUPE,
    borderRadius: LOUPE / 2,
    borderWidth: LOUPE_BORDER,
    borderColor: Closet.ink,
    backgroundColor: Closet.lining,
    overflow: 'hidden',
  },
  cross: {
    position: 'absolute',
    left: LOUPE_INSIDE / 2 - 3,
    top: LOUPE_INSIDE / 2 - 3,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Closet.ink,
  },
  tools: { paddingHorizontal: PageGutter, paddingTop: 14, gap: 14 },
  modes: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: Closet.edge,
    backgroundColor: Closet.night,
  },
  mode: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeOn: { ...Surface.brass },
  hint: { ...Type.small, color: Closet.muted, textAlign: 'center' },
  error: { ...Type.small, color: Closet.rust, textAlign: 'center' },
  link: { ...Type.smallBold, color: Closet.brass },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  words: { flex: 1 },
  // As tall as the brush and smart edges rows, so the picture doesn't jump.
  sizes: { height: 96, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  percent: { ...Type.display, color: Closet.ivory, minWidth: 108, textAlign: 'center' },
  label: { ...Type.label, color: Closet.ivory },
  small: { ...Type.small, color: Closet.muted },
  brushes: { flexDirection: 'row', gap: 4 },
  brush: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  brushOn: { borderColor: Closet.brass },
  dot: { backgroundColor: Closet.ivory },
  reset: { alignSelf: 'center', paddingVertical: 2 },
  off: { opacity: 0.4 },
});
