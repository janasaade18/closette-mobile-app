export type CutoutStroke = {
  mode: 'erase' | 'keep';
  /** Brush width, as a share of the longer side of the picture. */
  size: number;
  /** The server moves the edge of the stroke onto the edge in the photo. */
  smart: boolean;
  /** 0 to 1, across and down the picture. */
  points: [number, number][];
};

export type Size = { width: number; height: number };
export type Point = { x: number; y: number };

/** How the picture lies in the frame: zoomed around its middle, then moved. */
export type Camera = { scale: number; x: number; y: number };

export const FIT: Camera = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 10;
/** The server takes 2000 points in one stroke. */
export const MAX_POINTS = 1500;
/** On the screen, whatever the zoom: zoom in and the same brush is finer. */
export const BRUSHES = [10, 18, 28, 42, 60] as const;

/** The largest picture that fits in the frame. */
export function fitInside(picture: Size, frame: Size): Size {
  if (picture.width <= 0 || picture.height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(frame.width / picture.width, frame.height / picture.height);
  return { width: picture.width * scale, height: picture.height * scale };
}

/** A finger in the frame, as a place in the picture (0 to 1 inside it). */
export function toPicture(finger: Point, frame: Size, drawn: Size, camera: Camera): [number, number] {
  const x = (finger.x - frame.width / 2 - camera.x) / camera.scale / drawn.width + 0.5;
  const y = (finger.y - frame.height / 2 - camera.y) / camera.scale / drawn.height + 0.5;
  return [tidy(x), tidy(y)];
}

/** Four decimals are a tenth of a pixel, and keep a stroke small to send. */
function tidy(value: number) {
  return Math.round(Math.min(2, Math.max(-1, value)) * 10000) / 10000;
}

/** Brush width for the server, from the width on the screen. */
export function brushShare(brush: number, drawn: Size, camera: Camera): number {
  const share = brush / camera.scale / Math.max(drawn.width, drawn.height, 1);
  return Math.round(Math.min(0.5, Math.max(0.002, share)) * 10000) / 10000;
}

/** Adds a point when the finger moved far enough to matter. */
export function addPoint(
  points: [number, number][],
  next: [number, number],
  drawn: Size,
  camera: Camera,
  brush = 0,
): [number, number][] {
  const last = points[points.length - 1];
  if (points.length >= MAX_POINTS) return points;
  if (last) {
    const moved = Math.hypot((next[0] - last[0]) * drawn.width, (next[1] - last[1]) * drawn.height) * camera.scale;
    if (moved < Math.max(4, brush * 0.15)) return points;
  }
  return [...points, next];
}

/**
 * The camera after two fingers moved: what was under them stays under them.
 */
export function pinch(start: Camera, from: [Point, Point], to: [Point, Point], frame: Size, drawn: Size): Camera {
  const before = Math.max(1, Math.hypot(from[0].x - from[1].x, from[0].y - from[1].y));
  const after = Math.max(1, Math.hypot(to[0].x - to[1].x, to[0].y - to[1].y));
  const scale = Math.min(MAX_ZOOM, Math.max(1, (start.scale * after) / before));
  const middleOf = (pair: [Point, Point]) => ({
    x: (pair[0].x + pair[1].x) / 2 - frame.width / 2,
    y: (pair[0].y + pair[1].y) / 2 - frame.height / 2,
  });
  const a = middleOf(from);
  const b = middleOf(to);
  const ratio = scale / start.scale;
  return keepInView({ scale, x: b.x - (a.x - start.x) * ratio, y: b.y - (a.y - start.y) * ratio }, frame, drawn);
}

/** The picture can't be dragged out of the frame. */
export function keepInView(camera: Camera, frame: Size, drawn: Size): Camera {
  const roomX = Math.max(0, (drawn.width * camera.scale - frame.width) / 2 + (camera.scale > 1 ? frame.width / 4 : 0));
  const roomY = Math.max(0, (drawn.height * camera.scale - frame.height) / 2 + (camera.scale > 1 ? frame.height / 4 : 0));
  const hold = (value: number, room: number) => Math.min(room, Math.max(-room, value));
  return { scale: camera.scale, x: hold(camera.x, roomX), y: hold(camera.y, roomY) };
}

/** The strokes the picture on screen doesn't show yet, to draw over it meanwhile. */
export function waitingStrokes(all: CutoutStroke[], shown: CutoutStroke[]): CutoutStroke[] {
  const continues = shown.length <= all.length && shown.every((stroke, index) => stroke === all[index]);
  return continues ? all.slice(shown.length) : [];
}

export function sameStrokes(a: CutoutStroke[], b: CutoutStroke[]): boolean {
  return a.length === b.length && a.every((stroke, index) => stroke === b[index]);
}
