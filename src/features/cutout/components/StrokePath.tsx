import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Closet } from '@/constants/theme';

import type { CutoutStroke, Size } from '../utils/strokes';

const CHUNK = 20;

type Points = CutoutStroke['points'];

/**
 * A stroke, drawn from plain views while the server works on the real one.
 * It is only on screen for a moment.
 */
export const StrokePath = memo(function StrokePath({ stroke, drawn }: { stroke: CutoutStroke; drawn: Size }) {
  const width = stroke.size * Math.max(drawn.width, drawn.height);
  const color = stroke.mode === 'erase' ? Closet.rust : Closet.brass;
  const chunks: number[] = [];
  for (let start = 0; start < stroke.points.length; start += CHUNK) chunks.push(start);
  return (
    <View pointerEvents="none" needsOffscreenAlphaCompositing style={styles.stroke}>
      {chunks.map((start) => (
        <Chunk
          key={start}
          points={stroke.points}
          start={start}
          end={Math.min(stroke.points.length, start + CHUNK + 1)}
          drawnWidth={drawn.width}
          drawnHeight={drawn.height}
          width={width}
          color={color}
        />
      ))}
    </View>
  );
});

type ChunkProps = {
  points: Points;
  start: number;
  /** One past the last point; chunks share a point so the line has no gap. */
  end: number;
  drawnWidth: number;
  drawnHeight: number;
  width: number;
  color: string;
};

/** While the finger moves, only the last chunk of a long stroke is drawn again. */
const Chunk = memo(
  function Chunk({ points, start, end, drawnWidth, drawnHeight, width, color }: ChunkProps) {
    const places = points.slice(start, end).map(([x, y]) => [x * drawnWidth, y * drawnHeight] as const);
    return places.map(([x, y], index) => {
      const next = places[index + 1];
      const length = next ? Math.hypot(next[0] - x, next[1] - y) : 0;
      return (
        <View key={index} style={StyleSheet.absoluteFill}>
          <View
            style={{
              position: 'absolute',
              left: x - width / 2,
              top: y - width / 2,
              width,
              height: width,
              borderRadius: width / 2,
              backgroundColor: color,
            }}
          />
          {next ? (
            <View
              style={{
                position: 'absolute',
                left: (x + next[0] - length) / 2,
                top: (y + next[1] - width) / 2,
                width: length,
                height: width,
                backgroundColor: color,
                transform: [{ rotate: `${Math.atan2(next[1] - y, next[0] - x)}rad` }],
              }}
            />
          ) : null}
        </View>
      );
    });
  },
  (before, after) =>
    before.start === after.start &&
    before.end === after.end &&
    before.points[before.start] === after.points[after.start] &&
    before.points[before.end - 1] === after.points[after.end - 1] &&
    before.width === after.width &&
    before.color === after.color &&
    before.drawnWidth === after.drawnWidth &&
    before.drawnHeight === after.drawnHeight,
);

const styles = StyleSheet.create({
  // One see-through layer, so overlapping parts don't get darker.
  stroke: { ...StyleSheet.absoluteFill, opacity: 0.55 },
});
