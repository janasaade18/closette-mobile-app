import { photoState, photoSummary } from '../photoCheck';

const photo = { imageUrl: 'https://x/a.webp', photoReasons: [], photoTips: [] };

describe('photo check', () => {
  it('tells the brand why a photo was rejected', () => {
    const state = photoState({
      ...photo,
      photoStatus: 'rejected',
      photoReasons: [{ code: 'full_outfit', message: 'This shows a full outfit.' }],
    });
    expect(state).toEqual({ label: 'Rejected', tone: 'bad', detail: 'This shows a full outfit.' });
  });

  it('asks for a photo when there is none', () => {
    expect(photoState({ ...photo, imageUrl: null, photoStatus: 'pending' }).label).toBe('Needs a photo');
  });

  it('counts approved and rejected products and leaves out the zeros', () => {
    expect(
      photoSummary([
        { ...photo, photoStatus: 'approved' },
        { ...photo, photoStatus: 'approved' },
        { ...photo, photoStatus: 'rejected' },
        { ...photo, imageUrl: null, photoStatus: 'pending' },
      ]),
    ).toBe('2 approved · 1 rejected · 1 without a photo');
    expect(photoSummary([])).toBe('0 approved');
  });
});
