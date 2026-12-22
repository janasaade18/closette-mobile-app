import { photoSource } from '../photoSource';

describe('photoSource', () => {
  const link = 'https://x.supabase.co/storage/v1/object/sign/tryon-results/u/look.webp';

  it('keeps one cached copy when only the signature changes', () => {
    const first = photoSource(`${link}?token=one`);
    const second = photoSource(`${link}?token=two`);
    expect(first.cacheKey).toBe(second.cacheKey);
    expect(second.uri).toBe(`${link}?token=two`);
  });

  it('keeps the small copy apart from the full look', () => {
    expect(photoSource(`${link}?token=one`).cacheKey).not.toBe(
      photoSource(`${link.replace('.webp', '.thumb.webp')}?token=one`).cacheKey,
    );
  });
});
