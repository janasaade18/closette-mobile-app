/// <reference types="jest" />

import type { ClosetGarment } from '@/features/closet/types';

import { whyNoOutfit } from '../noOutfit';
import type { OccasionChip } from '../occasion';

const everyday: OccasionChip = { id: 'everyday', label: 'Everyday', occasion: 'casual' };
const work: OccasionChip = { id: 'work', label: 'Work', occasion: 'work' };

let nextId = 0;
const piece = (category: string, subcategory = '') =>
  ({ id: `${category}-${(nextId += 1)}`, category, subcategory }) as unknown as ClosetGarment;
const left = (rule: string, ...items: ClosetGarment[]) =>
  items.map((item) => ({ item_id: item.id, rules: [rule] }));

describe('whyNoOutfit', () => {
  it('asks for a first look when the closet is empty', () => {
    expect(whyNoOutfit({ wardrobe: [], chip: everyday }).title).toBe('Your closet is waiting');
  });

  it('says shoes are missing when everything else is there', () => {
    const why = whyNoOutfit({ wardrobe: [piece('tops'), piece('bottoms')], chip: everyday });
    expect(why.title).toBe('Barefoot isn’t a look');
    expect(why.button).toBe('Add shoes');
    expect(why.canSwitchOccasion).toBe(false);
  });

  it('takes a dress as a top and a bottom', () => {
    expect(whyNoOutfit({ wardrobe: [piece('one-piece')], chip: everyday }).button).toBe('Add shoes');
  });

  it('names a missing bottom or top', () => {
    expect(whyNoOutfit({ wardrobe: [piece('tops'), piece('footwear')], chip: everyday }).button).toBe('Add a bottom');
    expect(whyNoOutfit({ wardrobe: [piece('bottoms'), piece('shoes')], chip: everyday }).button).toBe('Add a top');
  });

  it('names everything that is missing', () => {
    expect(whyNoOutfit({ wardrobe: [piece('tops')], chip: everyday }).body).toBe(
      'You have tops. Snap a bottom and shoes to finish the look.',
    );
    expect(whyNoOutfit({ wardrobe: [piece('footwear')], chip: everyday }).title).toBe('Great shoes. Now what?');
    expect(whyNoOutfit({ wardrobe: [piece('accessories'), piece('outerwear')], chip: everyday }).title).toBe(
      'All extras, no outfit',
    );
  });

  it('blames the cold, and says for which pieces', () => {
    const sandals = piece('footwear', 'sandals');
    const why = whyNoOutfit({
      wardrobe: [piece('tops'), piece('bottoms'), sandals],
      excluded: left('temperature_range', sandals),
      weather: { temperature_c: 9.4, condition: 'clear' },
      chip: everyday,
    });
    expect(why.body).toBe('It’s 9° today, and your shoes are too light for that. Snap something warmer.');
    expect(why.canSwitchOccasion).toBe(true);
  });

  it('blames the heat', () => {
    const sweater = piece('tops', 'sweater');
    const why = whyNoOutfit({
      wardrobe: [sweater, piece('bottoms'), piece('footwear')],
      excluded: left('temperature_range', sweater),
      weather: { temperature_c: 31 },
      chip: everyday,
    });
    expect(why.body).toBe('It’s 31° today, and your tops are too warm for that. Snap something lighter.');
  });

  it('ignores a left-out piece when another one can take its place', () => {
    const sandals = piece('footwear', 'sandals');
    const why = whyNoOutfit({
      wardrobe: [piece('tops'), piece('bottoms'), sandals, piece('footwear', 'sneakers')],
      excluded: left('temperature_range', sandals),
      weather: { temperature_c: 9 },
      chip: everyday,
    });
    expect(why.title).toBe('Your clothes aren’t getting along');
  });

  it('blames the rain', () => {
    const flats = piece('footwear', 'flats');
    const why = whyNoOutfit({
      wardrobe: [piece('one-piece'), flats],
      excluded: left('unsuitable_condition', flats),
      weather: { temperature_c: 18, condition: 'rain' },
      chip: everyday,
    });
    expect(why.title).toBe('Not in this rain');
  });

  it('blames the occasion, and offers another one', () => {
    const shoes = piece('footwear', 'sneakers');
    const why = whyNoOutfit({
      wardrobe: [piece('tops'), piece('bottoms'), shoes],
      excluded: left('occasion_formality', shoes),
      chip: work,
    });
    expect(why.body).toBe('Your shoes aren’t right for work. Pick another occasion, or snap something that fits.');
    expect(why.canSwitchOccasion).toBe(true);
  });
});
