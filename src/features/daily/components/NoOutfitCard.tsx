import { StyleSheet, Text, View } from 'react-native';

import { ClosetButton, EmptyHangers, LitBox } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';

import type { NoOutfit } from '../noOutfit';
import type { OccasionChip } from '../occasion';
import { OccasionChips } from './OccasionChips';

type Props = {
  noOutfit: NoOutfit;
  selectedChip: OccasionChip;
  changingOccasion: boolean;
  onSelectOccasion: (chip: OccasionChip) => void;
  onAddPiece: () => void;
};

/** Takes the outfit's place when Muse can't make one, and says why. */
export function NoOutfitCard({ noOutfit, selectedChip, changingOccasion, onSelectOccasion, onAddPiece }: Props) {
  return (
    <View style={styles.wrap}>
      {noOutfit.canSwitchOccasion ? (
        <OccasionChips selectedChipId={selectedChip.id} disabled={changingOccasion} onSelect={onSelectOccasion} />
      ) : null}
      <LitBox>
        <View style={styles.empty}>
          <EmptyHangers count={3} />
          <Text style={styles.title}>{noOutfit.title}</Text>
          <Text style={styles.body}>{noOutfit.body}</Text>
          <ClosetButton label={noOutfit.button} kind="navy" onPress={onAddPiece} style={styles.button} />
        </View>
      </LitBox>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  empty: { alignItems: 'center', gap: 6, paddingTop: 34, paddingBottom: 24 },
  title: { ...Type.heading, color: Closet.ink, textAlign: 'center', marginTop: 20, paddingHorizontal: 20 },
  body: { ...Type.small, color: Closet.mutedInk, textAlign: 'center', paddingHorizontal: 28 },
  button: { alignSelf: 'stretch', marginTop: 18, marginHorizontal: 32 },
});
