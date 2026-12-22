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

export type TryOnOutfit = Partial<Record<TryOnSlot, TryOnSelection>>;

export type TryOnPhoto = {
  hasPhoto: boolean;
  photoUrl: string | null;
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
  resultUrl: string | null;
  /** A small copy for the gallery. Missing on looks made before it existed. */
  thumbUrl?: string | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
};
