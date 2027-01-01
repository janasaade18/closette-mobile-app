import type { ClosetGarment } from '@/features/closet/types';
import type { MuseWeather } from '@/features/muse/services/museApi';
import { museCategory } from '@/features/muse/services/museCategory';

import type { OccasionChip, OccasionChipId } from './occasion';

/** What to tell someone when Muse can't make today's outfit. */
export type NoOutfit = {
  title: string;
  body: string;
  button: string;
  /** Their closet has a full outfit, just not for this. Another occasion may work. */
  canSwitchOccasion: boolean;
};

/** An outfit is a top and a bottom, or a dress, and always shoes. */
type Part = 'top' | 'bottom' | 'dress' | 'shoes';

const PART_OF: Record<string, Part> = {
  tops: 'top',
  bottoms: 'bottom',
  'one-piece': 'dress',
  footwear: 'shoes',
};

const ONE: Record<Part, string> = { top: 'a top', bottom: 'a bottom', dress: 'a dress', shoes: 'shoes' };
const ALL: Record<Part, string> = { top: 'tops', bottom: 'bottoms', dress: 'dresses', shoes: 'shoes' };
const ADD: Record<Part, string> = {
  top: 'Add a top',
  bottom: 'Add a bottom',
  dress: 'Add a dress',
  shoes: 'Add shoes',
};

const FOR_OCCASION: Record<OccasionChipId, string> = {
  everyday: 'an everyday look',
  work: 'work',
  uni: 'uni',
  'going-out': 'going out',
  gym: 'the gym',
  events: 'an event',
  travel: 'travel',
};

/** Said when shuffling brings back the outfit that is already showing. */
export const ONLY_OUTFIT_NOTICE =
  'That’s the only outfit Muse can make today. We’d hate for you to be an outfit repeater, so snap a few more pieces.';

const EMPTY_CLOSET: NoOutfit = {
  title: 'Your closet is waiting',
  body: 'Snap a top, a bottom and shoes, and Muse will style your first look.',
  button: 'Add a piece',
  canSwitchOccasion: false,
};

function list(words: string[]): string {
  return words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The parts still needed, given the parts there are. */
function missingFrom(has: ReadonlySet<Part>): Part[] {
  const missing: Part[] = [];
  if (!has.has('dress')) {
    if (!has.has('top')) missing.push('top');
    if (!has.has('bottom')) missing.push('bottom');
  }
  if (!has.has('shoes')) missing.push('shoes');
  return missing;
}

function missingPieces(has: ReadonlySet<Part>, missing: Part[]): NoOutfit {
  const button = missing.length === 1 ? ADD[missing[0]!] : 'Add a piece';
  const say = (title: string, body: string): NoOutfit => ({ title, body, button, canSwitchOccasion: false });

  if (missing.length === 1 && missing[0] === 'shoes') {
    return say('Barefoot isn’t a look', 'Your clothes are ready to go, but there are no shoes in your closet. Snap a pair and Muse can dress you.');
  }
  if (missing.length === 1 && missing[0] === 'bottom') {
    return say('Half dressed doesn’t count', 'You have tops and shoes, but nothing to wear below. Snap jeans, trousers or a skirt.');
  }
  if (missing.length === 1) {
    return say('Something’s missing up top', 'You have bottoms and shoes, but no tops. Snap a shirt, a tee or a sweater.');
  }
  if (has.has('shoes')) {
    return say('Great shoes. Now what?', 'Shoes need an outfit to go with. Snap a top and a bottom, or a dress.');
  }
  if (has.size === 0) {
    return say('All extras, no outfit', 'Muse needs the basics first. Snap a top, a bottom and shoes, or a dress and shoes.');
  }
  return say('Halfway to an outfit', `You have ${list([...has].map((part) => ALL[part]))}. Snap ${list(missing.map((part) => ONE[part]))} to finish the look.`);
}

/**
 * Works out why there is no outfit. `excluded` is Muse's list of pieces it left
 * out, with the rules they broke. Wearing something again is never the reason:
 * that only makes an outfit less likely.
 */
export function whyNoOutfit(input: {
  wardrobe: readonly ClosetGarment[];
  excluded?: readonly { item_id: string; rules: string[] }[];
  weather?: MuseWeather;
  chip: OccasionChip;
}): NoOutfit {
  if (input.wardrobe.length === 0) return EMPTY_CLOSET;

  const pieces = input.wardrobe.flatMap((garment) => {
    const part = PART_OF[museCategory(garment.category) ?? ''];
    return part ? [{ id: garment.id, part, kind: garment.subcategory?.trim().toLowerCase() ?? '' }] : [];
  });
  const owned = new Set(pieces.map((piece) => piece.part));
  const missing = missingFrom(owned);
  if (missing.length > 0) return missingPieces(owned, missing);

  const rulesById = new Map((input.excluded ?? []).map((row) => [row.item_id, row.rules]));
  const usable = new Set(pieces.filter((piece) => !rulesById.has(piece.id)).map((piece) => piece.part));
  const stillMissing = missingFrom(usable);

  if (stillMissing.length > 0) {
    // Without a usable top or bottom, a dress would have done too.
    const needed = new Set<Part>(stillMissing);
    if (needed.has('top') || needed.has('bottom')) needed.add('dress');
    const blocked = [...needed].filter((part) => owned.has(part) && !usable.has(part));
    const left = pieces.filter((piece) => blocked.includes(piece.part));
    const broke = (rule: string) => left.filter((piece) => rulesById.get(piece.id)?.includes(rule));
    const names = list(blocked.map((part) => ALL[part]));
    const button = blocked.length === 1 ? ADD[blocked[0]!] : 'Add a piece';

    // Muse tries nearby occasions too, so weather is the reason if it plays a part.
    const temp = input.weather?.temperature_c;
    const wrongTemp = broke('temperature_range');
    if (wrongTemp.length > 0 && typeof temp === 'number') {
      const degrees = `${Math.round(temp)}°`;
      // Nothing is too light from 18° up. Boots are too warm from 17°.
      const tooWarm = temp >= 18 || (temp > 16 && wrongTemp.every((piece) => piece.kind === 'boots'));
      return tooWarm
        ? {
            title: 'Your closet is dressed for winter',
            body: `It’s ${degrees} today, and your ${names} are too warm for that. Snap something lighter.`,
            button,
            canSwitchOccasion: true,
          }
        : {
            title: 'Your closet is dressed for summer',
            body: `It’s ${degrees} today, and your ${names} are too light for that. Snap something warmer.`,
            button,
            canSwitchOccasion: true,
          };
    }
    if (broke('unsuitable_condition').length > 0) {
      const snow = input.weather?.condition === 'snow';
      return {
        title: snow ? 'Not in this snow' : 'Not in this rain',
        body: `Your ${names} won’t survive the ${snow ? 'snow' : 'rain'} today. Snap something that can take a little water.`,
        button,
        canSwitchOccasion: true,
      };
    }
    if (broke('occasion_formality').length > 0) {
      return {
        title: 'Nothing for this one yet',
        body: `Your ${names} aren’t right for ${FOR_OCCASION[input.chip.id]}. Pick another occasion, or snap something that fits.`,
        button,
        canSwitchOccasion: true,
      };
    }
  }

  return {
    title: 'Your clothes aren’t getting along',
    body: 'You have enough pieces, but some are too dressy to wear with the others. Snap something in between, like a plain shirt or simple shoes.',
    button: 'Add a piece',
    canSwitchOccasion: true,
  };
}
