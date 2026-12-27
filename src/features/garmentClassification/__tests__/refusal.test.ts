import {
  refusalCopy,
  statusCopy,
  type GarmentClassifyResult,
} from '@/features/garmentClassification/services/garmentClassificationApi';

const unclear = (reason: string | null) =>
  ({ status: 'unclear', reason }) as GarmentClassifyResult;

describe('a photo Closette refuses', () => {
  it('says a laptop screen is not clothing, and lets the user disagree', () => {
    expect(refusalCopy(unclear('not_clothing'))).toEqual({
      title: 'This doesn’t look like clothing',
      body: expect.stringContaining('one piece of clothing'),
      canNameIt: true,
    });
    expect(statusCopy(unclear('not_clothing'))).toBe('This doesn’t look like clothing');
  });

  it('does not offer to add a ring', () => {
    expect(refusalCopy(unclear('not_supported')).canNameIt).toBe(false);
  });

  it('has something to say for a reason it does not know', () => {
    expect(refusalCopy(unclear('something_new')).title).toBe('No clothing found in this photo');
    expect(refusalCopy(unclear(null)).title).toBe('No clothing found in this photo');
  });
});
