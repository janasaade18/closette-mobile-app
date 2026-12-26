import type { Tone } from '@/features/portal/ui';
import type { BrandApplicationStatus } from '@/lib/database.types';

export const APPLICATION_STATUS: Record<BrandApplicationStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'brass' },
  approved: { label: 'Approved', tone: 'olive' },
  rejected: { label: 'Rejected', tone: 'rust' },
};
