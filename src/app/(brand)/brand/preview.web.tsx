import { StyleSheet, View } from 'react-native';

import { Closet } from '@/constants/theme';
import { BrandShell } from '@/features/portal/PortalShell';
import PublicBrandScreen from '@/features/shop/screens/PublicBrandScreen';

/** The brand's page as shoppers see it, at the width of a phone. */
export default function BrandPreviewRoute() {
  return (
    <BrandShell live={false}>
      <View style={styles.center}>
        <View style={styles.phone}>
          <PublicBrandScreen />
        </View>
      </View>
    </BrandShell>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', paddingVertical: 24 },
  phone: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    overflow: 'hidden',
    borderRadius: 36,
    borderWidth: 8,
    borderColor: Closet.night,
  },
});
