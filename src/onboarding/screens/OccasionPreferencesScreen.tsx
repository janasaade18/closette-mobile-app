import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BrassSwitch, type ClosetIcon, Drawer, Icons } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import OnboardingStep from '@/onboarding/components/OnboardingStep';
import { OCCASIONS } from '@/onboarding/options';
import { useOnboarding } from '@/onboarding/OnboardingContext';

const OCCASION_ICONS: Record<string, ClosetIcon> = {
  Work: { ios: 'briefcase', android: 'work', web: 'work' },
  Uni: { ios: 'graduationcap', android: 'school', web: 'school' },
  'Going out': { ios: 'wineglass', android: 'nightlife', web: 'nightlife' },
  Gym: { ios: 'dumbbell', android: 'fitness_center', web: 'fitness_center' },
  Events: { ios: 'party.popper', android: 'celebration', web: 'celebration' },
  Travel: { ios: 'airplane', android: 'flight', web: 'flight' },
};

interface OccasionPreferencesScreenProps {
  onContinue: () => void;
  onBack?: () => void;
  onSignOut?: () => void;
}

export default function OccasionPreferencesScreen({
  onContinue,
  onBack,
  onSignOut,
}: OccasionPreferencesScreenProps) {
  const { preferences, saveStep } = useOnboarding();
  const [selectedOccasions, setSelectedOccasions] = useState<string[]>(
    preferences.commonOccasions,
  );
  const [weatherAware, setWeatherAware] = useState(
    preferences.weatherAware ?? true,
  );

  const toggleOccasion = (occasion: string) => {
    setSelectedOccasions((current) =>
      current.includes(occasion)
        ? current.filter((item) => item !== occasion)
        : [...current, occasion],
    );
  };

  const handleContinue = () => {
    saveStep(5, {
      commonOccasions: selectedOccasions,
      weatherAware,
    });
    onContinue();
  };

  return (
    <OnboardingStep
      step={4}
      title="Where do you dress for?"
      subtitle="Choose your usual occasions so suggestions match your week."
      onAction={handleContinue}
      onBack={onBack}
      onSignOut={onSignOut}>
      <View style={styles.grid}>
        {OCCASIONS.map((occasion) => {
          const on = selectedOccasions.includes(occasion);
          return (
            <Pressable
              key={occasion}
              accessibilityRole="button"
              accessibilityLabel={occasion}
              accessibilityState={{ selected: on }}
              onPress={() => toggleOccasion(occasion)}
              style={[styles.tile, on && styles.tileOn]}>
              <View style={styles.tileTop}>
                <SymbolView
                  name={OCCASION_ICONS[occasion] ?? Icons.hanger}
                  size={24}
                  tintColor={on ? Closet.brassLight : Closet.muted}
                />
                {on ? <SymbolView name={Icons.check} size={18} tintColor={Closet.brassLight} /> : null}
              </View>
              <Text style={styles.tileText}>{occasion}</Text>
            </Pressable>
          );
        })}
      </View>

      <Drawer
        title="Weather-aware"
        subtitle="Use my location for outfits"
        icon={{ ios: 'cloud.sun', android: 'partly_cloudy_day', web: 'partly_cloudy_day' }}
        right={<BrassSwitch label="Weather-aware" value={weatherAware} onValueChange={setWeatherAware} />}
      />
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, marginBottom: 24 },
  tile: {
    width: '48%',
    height: 92,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
    backgroundColor: Closet.night,
    borderWidth: 1.5,
    borderColor: Closet.edge,
  },
  tileOn: { backgroundColor: Closet.panel, borderColor: Closet.brass },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between' },
  tileText: { ...Type.label, color: Closet.ivory },
});
