import { Image, type ImageLoadEventData } from 'expo-image';
import { useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Closet, Shadow, Surface } from '@/constants/theme';

import { computeCropOverlayRects, resolveCropBox, TARGET_CROP_ASPECT } from '../photoCheck';
import { photoSource } from '../photoSource';
import type { TryOnPhoto } from '../types';

type Props = {
  /** Remote or local image URI to display. */
  uri: string;
  /** Optional photo metadata containing crop_box. */
  photo?: TryOnPhoto | null;
  /** Whether to dim outside the kept 3:4 crop area. */
  showCropOverlay?: boolean;
  /** Optional max height for the preview container. */
  maxHeight?: number;
};

/** Width of the brass frame around the picture. */
const FRAME = 5;

export function PhotoCropPreview({
  uri,
  photo,
  showCropOverlay = true,
  maxHeight = 240,
}: Props) {
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [room, setRoom] = useState(0);
  const [boxSize, setBoxSize] = useState<{ width: number; height: number }>({ width: 0, height: 0 });

  const aspectRatio = useMemo(() => {
    if (!imageSize || !imageSize.width || !imageSize.height) return TARGET_CROP_ASPECT;
    return Math.max(0.45, Math.min(1.6, imageSize.width / imageSize.height));
  }, [imageSize]);

  const cropBox = useMemo(
    () => resolveCropBox(photo, imageSize?.width ?? 0, imageSize?.height ?? 0),
    [photo, imageSize],
  );

  const overlay = useMemo(() => {
    if (!showCropOverlay || boxSize.width <= 0 || boxSize.height <= 0) return null;
    return computeCropOverlayRects(cropBox, boxSize.width, boxSize.height);
  }, [showCropOverlay, cropBox, boxSize]);

  const handleLoad = (event: ImageLoadEventData) => {
    const { width, height } = event.source ?? {};
    if (width > 0 && height > 0) {
      setImageSize({ width, height });
    }
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setBoxSize({ width, height });
    }
  };

  // As tall as allowed, unless that would be wider than the screen.
  const width = Math.min(room, maxHeight * aspectRatio);

  const source = uri.startsWith('http') ? photoSource(uri) : { uri };

  return (
    <View
      style={styles.outer}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width - FRAME * 2)}>
      <View style={styles.brassFrame}>
        <View
          onLayout={handleLayout}
          style={[styles.frameContainer, { width, height: width / aspectRatio }]}>
          <Image
            source={source}
            style={styles.image}
            contentFit="cover"
            onLoad={handleLoad}
          />
          {overlay ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              {overlay.dimTop.height > 0.5 ? <View style={[styles.dim, overlay.dimTop]} /> : null}
              {overlay.dimBottom.height > 0.5 ? <View style={[styles.dim, overlay.dimBottom]} /> : null}
              {overlay.dimLeft.width > 0.5 ? <View style={[styles.dim, overlay.dimLeft]} /> : null}
              {overlay.dimRight.width > 0.5 ? <View style={[styles.dim, overlay.dimRight]} /> : null}
              <View style={[styles.cropBorder, overlay.frame]} />
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
    alignItems: 'center',
  },
  brassFrame: { padding: FRAME, borderRadius: 23, ...Surface.metal, ...Shadow.large },
  frameContainer: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: Closet.edge,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  dim: {
    position: 'absolute',
    backgroundColor: 'rgba(6, 15, 32, 0.45)',
  },
  cropBorder: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: Closet.brassLight,
  },
});
