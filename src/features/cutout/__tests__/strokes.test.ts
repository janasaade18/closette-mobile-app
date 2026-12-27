import {
  FIT,
  MAX_POINTS,
  MAX_ZOOM,
  addPoint,
  brushShare,
  fitInside,
  keepInView,
  pinch,
  sameStrokes,
  toPicture,
  waitingStrokes,
  type CutoutStroke,
} from '../utils/strokes';

const frame = { width: 400, height: 400 };
const drawn = fitInside({ width: 768, height: 1024 }, frame);
const stroke = (x: number): CutoutStroke => ({ mode: 'erase', size: 0.05, smart: true, points: [[x, x]] });

describe('from the finger to the picture', () => {
  it('fits the whole picture in the frame', () => {
    expect(drawn).toEqual({ width: 300, height: 400 });
  });

  it('puts a finger where the picture is', () => {
    expect(toPicture({ x: 200, y: 200 }, frame, drawn, FIT)).toEqual([0.5, 0.5]);
    // The picture starts 50 px from the left.
    expect(toPicture({ x: 50, y: 0 }, frame, drawn, FIT)).toEqual([0, 0]);
  });

  it('still hits the same place when zoomed and moved', () => {
    const camera = { scale: 4, x: 60, y: -20 };
    // Picture place (0.25, 0.75), then through the camera onto the screen.
    const x = 200 + camera.x + (0.25 - 0.5) * drawn.width * camera.scale;
    const y = 200 + camera.y + (0.75 - 0.5) * drawn.height * camera.scale;
    expect(toPicture({ x, y }, frame, drawn, camera)).toEqual([0.25, 0.75]);
  });

  it('makes the same brush finer when zoomed in', () => {
    expect(brushShare(40, drawn, FIT)).toBe(0.1);
    expect(brushShare(40, drawn, { ...FIT, scale: 4 })).toBe(0.025);
  });
});

describe('two fingers', () => {
  it('keeps what is under them under them', () => {
    const from: [{ x: number; y: number }, { x: number; y: number }] = [
      { x: 220, y: 200 },
      { x: 260, y: 200 },
    ];
    const to: typeof from = [
      { x: 210, y: 210 },
      { x: 290, y: 210 },
    ];
    const before = toPicture({ x: 240, y: 200 }, frame, drawn, FIT);
    const camera = pinch(FIT, from, to, frame, drawn);
    expect(camera.scale).toBe(2);
    expect(toPicture({ x: 250, y: 210 }, frame, drawn, camera)).toEqual(before);
  });

  it('stays between the whole picture and ten times', () => {
    const near: [{ x: number; y: number }, { x: number; y: number }] = [
      { x: 200, y: 200 },
      { x: 202, y: 200 },
    ];
    const far: typeof near = [
      { x: 0, y: 200 },
      { x: 400, y: 200 },
    ];
    expect(pinch(FIT, near, far, frame, drawn).scale).toBe(MAX_ZOOM);
    expect(pinch(FIT, far, near, frame, drawn)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('never loses the picture outside the frame', () => {
    const lost = keepInView({ scale: 2, x: 9999, y: -9999 }, frame, drawn);
    expect(lost).toEqual({ scale: 2, x: 200, y: -300 });
  });
});

describe('strokes', () => {
  it('skips points that hardly moved and stops at the limit', () => {
    const start: [number, number][] = [[0.5, 0.5]];
    expect(addPoint(start, [0.505, 0.5], drawn, FIT)).toBe(start);
    expect(addPoint(start, [0.52, 0.5], drawn, FIT)).toHaveLength(2);
    const full = Array.from({ length: MAX_POINTS }, (_, i): [number, number] => [i % 2, 0]);
    expect(addPoint(full, [0.5, 0.9], drawn, FIT)).toBe(full);
  });

  it('draws only the strokes the server has not drawn yet', () => {
    const [a, b, c] = [stroke(0.1), stroke(0.2), stroke(0.3)];
    expect(waitingStrokes([a, b, c], [a])).toEqual([b, c]);
    expect(waitingStrokes([a, b], [a, b])).toEqual([]);
    // After an undo the picture on screen has more than it should; nothing to add.
    expect(waitingStrokes([a], [a, b])).toEqual([]);
    expect(waitingStrokes([a, c], [a, b])).toEqual([]);
  });

  it('knows when nothing was changed', () => {
    const a = stroke(0.1);
    expect(sameStrokes([a], [a])).toBe(true);
    expect(sameStrokes([], [a])).toBe(false);
  });
});
