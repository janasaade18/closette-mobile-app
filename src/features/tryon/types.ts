export type TryOnSlot = 'top' | 'bottom' | 'dress' | 'outer';
export type TryOnSource = 'closet' | 'shop';

/** A piece chosen in the outfit picker. */
export type TryOnSelection = {
  source: TryOnSource;
  id: string;
  slot: TryOnSlot;
  name: string;
  imageUrl: string | null;
  /** Shop pieces only. */
  brandId?: string | null;
  brandName?: string | null;
  price?: number | null;
};

export type TryOnExtraKind = 'shoes' | 'bag' | 'accessory';

/** Shown next to the picture. The AI doesn't put it on the person. */
export type TryOnExtra = Omit<TryOnSelection, 'slot'> & { kind: TryOnExtraKind };

export type TryOnOutfit = Partial<Record<TryOnSlot, TryOnSelection>>;

/** Normalized [x, y, w, h] in 0..1 describing the kept 3:4 area of a try-on photo. */
export type TryOnCropBox = [number, number, number, number];

export type TryOnPhoto = {
  hasPhoto: boolean;
  photoUrl: string | null;
  crop_box?: TryOnCropBox | null;
  cropBox?: TryOnCropBox | null;
  message?: string | null;
  warning?: string | null;
  notice?: string | null;
};

export type TryOnJobStatus = 'queued' | 'running' | 'succeeded' | 'failed';

export type TryOnPieceView = {
  source: TryOnSource;
  id: string;
  slot: TryOnSlot;
  name: string;
  imageUrl: string | null;
  brandId: string | null;
  brandName: string | null;
  price: number | null;
};

export type TryOnJob = {
  id: string;
  status: TryOnJobStatus;
  totalSteps: number;
  completedSteps: number;
  currentPiece: TryOnPieceView | null;
  pieces: TryOnPieceView[];
  /** Missing when the server is older than the app. */
  extras?: TryOnExtra[];
  resultUrl: string | null;
  /** A small copy for the gallery. Missing on looks made before it existed. */
  thumbUrl?: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};
