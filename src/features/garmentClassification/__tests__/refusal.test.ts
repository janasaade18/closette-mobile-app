import {
  badLightTitle,
  refusalCopy,
  statusCopy,
  type GarmentClassifyResult,
} from '@/features/garmentClassification/services/garmentClassificationApi';

const unclear = (reason: string | null) =>
  ({ status: 'unclear', reason }) as GarmentClassifyResult;

describe('a photo Closette refuses', () => {
  it('says a laptop screen is not clothing, and lets the user disagree', () => {
    expect(refusalCopy(unclear('not_clothing'))).toEqual({
      title: 'Haha, very funny',
      body: expect.stringContaining('no garment in this photo'),
      canNameIt: true,
    });
    expect(statusCopy(unclear('not_clothing'))).toBe('Haha, very funny');
  });

  it('does not offer to add a ring', () => {
    expect(refusalCopy(unclear('not_supported')).canNameIt).toBe(false);
  });

  it('has something to say for a reason it does not know', () => {
    expect(refusalCopy(unclear('something_new')).title).toBe('No clothing found in this photo');
    expect(refusalCopy(unclear(null)).title).toBe('No clothing found in this photo');
  });

  it('does not call a photo that is too bright too dark', () => {
    expect(badLightTitle({ blocking: ['highlight_clip'], issues: ['highlight_clip'] })).toBe(
      'It’s too bright to read',
    );
    expect(badLightTitle({ blocking: [], issues: ['too_dark', 'shadow_clip'] })).toBe('It’s too dark to read');
  });
});
