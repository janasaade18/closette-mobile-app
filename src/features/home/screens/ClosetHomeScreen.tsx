import { useRouter } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { SymbolView } from 'expo-symbols';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { avatarImageUrl, fetchFeaturedProducts } from '@/features/catalog/api';
import { useCatalogResource } from '@/features/catalog/useCatalogResource';
import type { CatalogProduct } from '@/features/catalog/types';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import PrimaryButton from '@/onboarding/components/PrimaryButton';
import { useOnboarding } from '@/onboarding/OnboardingContext';
interface ClosetHomeScreenProps { onAddPiece: () => void }
type GarmentKind = 'shirt' | 'pants' | 'shoe';
type QuickActionIcon = ComponentProps<typeof SymbolView>['name'];
function Garment({ kind, color, tileColor }: { kind: GarmentKind; color: string; tileColor: string }) {
  if (kind === 'shirt') return <View style={styles.shirt}><View style={[styles.sleeve, styles.leftSleeve, { backgroundColor: color }]} /><View style={[styles.sleeve, styles.rightSleeve, { backgroundColor: color }]} /><View style={[styles.shirtBody, { backgroundColor: color }]}><View style={[styles.neck, { backgroundColor: tileColor }]} /></View></View>;
  if (kind === 'pants') return <View style={styles.pants}><View style={[styles.pantLeg, { backgroundColor: color }]} /><View style={[styles.pantLeg, { backgroundColor: color }]} /></View>;
  return <View style={styles.shoe}><View style={[styles.shoeUpper, { backgroundColor: color }]} /><View style={styles.shoeSole} /></View>;
}
function OutfitItem({ kind, background, color = Colors.light.primary, recent = false }: { kind: GarmentKind; background: string; color?: string; recent?: boolean }) {
  return <View style={[styles.outfitItem, recent && styles.recentOutfitItem, { backgroundColor: background }]}><Garment kind={kind} color={color} tileColor={background} /></View>;
}
export default function ClosetHomeScreen({ onAddPiece }: ClosetHomeScreenProps) {
  const router = useRouter();
  const { profile } = useAuth();
  const { preferences } = useOnboarding();
  const featured = useCatalogResource(fetchFeaturedProducts);
  const [featuredProduct, setFeaturedProduct] = useState<CatalogProduct | null>(null);
  const name =
    profile?.display_name?.trim() ||
    preferences.name?.trim() ||
    'there';
  const photoUrl =
    avatarImageUrl(profile?.photo_url ?? null) ??
    preferences.photoUri ??
    null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}><View style={styles.screen}><View pointerEvents="none" style={styles.topOrb} /><View pointerEvents="none" style={styles.bottomOrb} /><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
    <View style={styles.header}><View><Text style={styles.greeting}>{greeting}</Text><Text style={styles.name}>{name}</Text></View><View style={styles.headerActions}><View style={styles.weather}><SymbolView name={{ ios: 'cloud.sun.fill', android: 'partly_cloudy_day', web: 'partly_cloudy_day' }} tintColor={Colors.light.primary} size={16} /><Text style={styles.weatherText}>{'18\u00B0'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Open profile settings" onPress={() => router.navigate('/profile')} style={styles.avatar}>{photoUrl ? <Image source={{ uri: photoUrl }} style={styles.avatarImage} /> : <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>}</Pressable></View></View>
    <View style={styles.lookCard}><View style={styles.lookHeader}><Text style={styles.lookTitle}>Today&apos;s look</Text><View style={styles.match}><Text style={styles.matchText}>Match 92%</Text></View></View><View style={styles.outfitRow}><OutfitItem kind="shirt" background={Colors.light.softBlue} /><OutfitItem kind="pants" background={Colors.light.sand} color={Colors.light.blueSlate} /><OutfitItem kind="shoe" background={Colors.light.softBlue} /></View><PrimaryButton title="Wear this today" onPress={() => Alert.alert("Today's look", 'Your outfit is ready for today.')} bottomSpacing={0} /></View>
    <View style={styles.quickActions}><QuickAction icon={{ ios: 'plus', android: 'add', web: 'add' }} title="Add item" onPress={onAddPiece} /><QuickAction icon={{ ios: 'viewfinder', android: 'center_focus_strong', web: 'center_focus_strong' }} title="Try on" onPress={() => router.push('/see-it-on-me')} /><QuickAction icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} title="Plan week" onPress={() => Alert.alert('Plan week', 'Weekly planning is coming soon.')} /></View>
    {!featured.loading && !featured.error && featured.data.length > 0 ? (
      <View style={styles.featuredSection}>
        <Text style={styles.sectionTitle}>Featured in the shop</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentItems}>
          {featured.data.map((item) => (
            <FeaturedProductCard key={item.id} product={item} onPress={() => setFeaturedProduct(item)} />
          ))}
        </ScrollView>
      </View>
    ) : null}
    <View style={styles.recentSection}><Text style={styles.sectionTitle}>Recently added</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentItems}><OutfitItem kind="shirt" background={Colors.light.softBlue} color={Colors.light.blueSlate} recent /><OutfitItem kind="pants" background={Colors.light.sand} recent /><OutfitItem kind="shoe" background={Colors.light.backgroundElement} recent /><OutfitItem kind="shirt" background={Colors.light.softBlue} recent /></ScrollView></View>
  </ScrollView>
  <FeaturedProductSheet product={featuredProduct} returnTo="/home" buySource="home" onClose={() => setFeaturedProduct(null)} />
  </View></SafeAreaView>;
}
function QuickAction({ icon, title, onPress }: { icon: QuickActionIcon; title: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={styles.quickAction}><SymbolView name={icon} tintColor={Colors.light.primary} size={25} /><Text style={styles.quickTitle}>{title}</Text></Pressable>;
}
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas }, screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas }, content: { paddingHorizontal: PageGutter, paddingTop: 24, paddingBottom: 125 }, topOrb: { position: 'absolute', width: 152, height: 152, borderRadius: 76, right: -66, top: -92, backgroundColor: Colors.light.warmOrb }, bottomOrb: { position: 'absolute', width: 268, height: 268, borderRadius: 134, left: -112, top: 455, backgroundColor: Colors.light.coolOrb },
  header: { minHeight: 86, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }, greeting: { fontSize: 16, fontFamily: Typeface.body, color: Colors.light.textSecondary }, name: { fontSize: 32, lineHeight: 37, fontFamily: Typeface.display, color: Colors.light.primary }, headerActions: { flexDirection: 'row', alignItems: 'center', gap: 11 }, weather: { height: 40, paddingHorizontal: 14, borderRadius: 22, backgroundColor: Colors.light.backgroundElement, flexDirection: 'row', alignItems: 'center', gap: 6 }, weatherText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary }, avatar: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.light.primary, overflow: 'hidden' }, avatarImage: { width: 50, height: 50 }, avatarText: { color: Colors.light.onPrimary, fontSize: 18, fontFamily: Typeface.display },
  lookCard: { paddingHorizontal: 22, paddingTop: 21, paddingBottom: 21, borderRadius: 30, backgroundColor: Colors.light.backgroundElement, marginBottom: 17 }, lookHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }, lookTitle: { color: Colors.light.primary, fontSize: 20, fontFamily: Typeface.display }, match: { backgroundColor: Colors.light.softBlueAlt, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 7 }, matchText: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary }, outfitRow: { flexDirection: 'row', gap: 12, marginBottom: 17 }, outfitItem: { flex: 1, height: 104, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }, recentOutfitItem: { width: 90, height: 90, flex: 0, borderRadius: 26 },
  shirt: { width: 54, height: 60, alignItems: 'center', justifyContent: 'center' }, sleeve: { position: 'absolute', top: 7, width: 20, height: 24, borderRadius: 4 }, leftSleeve: { left: 0, transform: [{ rotate: '-28deg' }] }, rightSleeve: { right: 0, transform: [{ rotate: '28deg' }] }, shirtBody: { width: 34, height: 45, marginTop: 12, borderRadius: 3, alignItems: 'center' }, neck: { width: 15, height: 8, borderBottomLeftRadius: 9, borderBottomRightRadius: 9 }, pants: { height: 52, flexDirection: 'row', gap: 3 }, pantLeg: { width: 16, height: 50, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 }, shoe: { width: 58, height: 28, justifyContent: 'flex-end' }, shoeUpper: { position: 'absolute', left: 3, bottom: 5, width: 49, height: 18, borderTopLeftRadius: 17, borderTopRightRadius: 7, transform: [{ skewX: '-18deg' }] }, shoeSole: { width: 58, height: 5, borderRadius: 4, backgroundColor: Colors.light.primary },
  quickActions: { flexDirection: 'row', gap: 12, marginBottom: 25 }, quickAction: { flex: 1, height: 90, borderRadius: 27, backgroundColor: Colors.light.backgroundElement, alignItems: 'center', justifyContent: 'center', gap: 6 }, quickTitle: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 14 }, featuredSection: { marginBottom: 25 }, recentSection: { marginTop: 1 }, sectionTitle: { color: Colors.light.primary, fontFamily: Typeface.display, fontSize: 19, marginBottom: 10 }, recentItems: { gap: 12 },
});
