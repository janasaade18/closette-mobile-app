/// <reference types="jest" />

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import type { ClosetGarment } from '@/features/closet/types';

import {
  COLOR_FAMILIES,
  FAMILY_ORDER,
  colorLabel,
  nameColor,
  readColor,
  readGarmentColors,
  withFamily,
  type ColorFamily,
} from '../utils/colorFamilies';
import { colorFamilyGroups, filterAndSortGarments } from '../utils/closetOrganize';
// A copy of the backend's ml/garment/color_pattern/color_golden.json.
import golden from './colorGolden.json';

const piece = (id: string, primary: object | null) =>
  ({
    id,
    category: 'tops',
    subcategory: 't-shirt',
    color: primary ? { primary } : null,
    created_at: '2026-12-22T10:00:00Z',
  }) as unknown as ClosetGarment;

const ids = (garments: ClosetGarment[]) => garments.map((garment) => garment.id);

describe('color families', () => {
  it('names colors exactly like the server', () => {
    for (const row of golden) {
      expect({ ...row, ...nameColor(row.hex) }).toEqual(row);
      expect(nameColor(row.hex, row.asked as ColorFamily).shade).toBe(row.asked_shade);
    }
  });

  it('shows every family once', () => {
    expect([...FAMILY_ORDER].sort()).toEqual(Object.keys(COLOR_FAMILIES).sort());
  });

  it('labels a shade inside its family', () => {
    expect(colorLabel({ family: 'green', name: 'lime' })).toBe('Green · Lime');
    expect(colorLabel({ family: 'green', name: 'green' })).toBe('Green');
  });

  it('gives pieces saved before families one', () => {
    expect(readColor({ name: 'yellow', hex: '#C8D143' })).toMatchObject({
      family: 'green',
      name: 'lime',
    });
    expect(readColor({ name: 'sky blue' })).toMatchObject({ family: 'blue', name: 'light blue' });
    expect(readColor({ name: 'multicolor' })).toBeNull();
    expect(readColor(null)).toBeNull();
  });

  it('drops the extra colors old results listed for shadows', () => {
    const jeans = readGarmentColors({
      primary: { name: 'blue', hex: '#5B74A9', proportion: 0.31 },
      secondary: [
        { name: 'sky blue', hex: '#7E9CD1', proportion: 0.31 },
        { name: 'navy', hex: '#3A4B81', proportion: 0.1 },
      ],
      is_multicolor: true,
    });
    expect(jeans).toMatchObject({
      primary: { family: 'blue', name: 'denim' },
      secondary: [],
      is_multicolor: false,
    });
  });

  it('leaves new results as the server sent them', () => {
    const striped = {
      primary: { name: 'navy', family: 'blue', hex: '#1C2A5C', proportion: 0.6 },
      secondary: [{ name: 'white', family: 'white', hex: '#FAFAFA', proportion: 0.4 }],
      is_multicolor: true,
    };
    expect(readGarmentColors(striped)).toEqual(striped);
  });

  it('finds the shade when the user picks another family', () => {
    const detected = { name: 'mustard', family: 'yellow', hex: '#B8C040', proportion: 1 };
    expect(withFamily(detected, 'yellow')).toMatchObject({ name: 'mustard', hex: '#B8C040' });
    expect(withFamily(detected, 'green')).toMatchObject({ family: 'green', name: 'lime' });
    expect(withFamily(null, 'red')).toMatchObject({ family: 'red', name: 'red' });
  });
});

describe('closet colors', () => {
  const closet = [
    piece('lime-1', { name: 'lime', family: 'green', hex: '#CFD846' }),
    piece('lime-2', { name: 'lime', family: 'green', hex: '#A8CC34' }),
    piece('olive', { name: 'olive', family: 'green', hex: '#60662A' }),
    piece('navy', { name: 'navy', family: 'blue', hex: '#1C2A5C' }),
    piece('none', null),
  ];
  const show = (colorFamily: ColorFamily | null, shade: string | null, query = '') =>
    ids(
      filterAndSortGarments({
        garments: closet,
        bucket: 'all',
        colorFamily,
        shade,
        pattern: null,
        query,
        sort: 'newest',
      }),
    );

  it('groups two limes with different hex values under one tag', () => {
    expect(colorFamilyGroups(closet)).toEqual([
      { family: 'blue', count: 1, shades: [{ shade: 'navy', count: 1 }] },
      {
        family: 'green',
        count: 3,
        shades: [
          { shade: 'lime', count: 2 },
          { shade: 'olive', count: 1 },
        ],
      },
    ]);
  });

  it('filters by family, then by shade', () => {
    expect(show('green', null)).toEqual(['lime-1', 'lime-2', 'olive']);
    expect(show('green', 'lime')).toEqual(['lime-1', 'lime-2']);
    expect(show(null, null)).toHaveLength(5);
  });

  it('finds a lime piece when searching for green', () => {
    expect(show(null, null, 'green')).toEqual(['lime-1', 'lime-2', 'olive']);
  });
});
