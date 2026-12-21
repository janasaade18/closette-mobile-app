import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

import { useAuth } from '@/features/auth/AuthContext';

import { UserPreferences } from './models/UserPreferences';

const defaultPreferences: UserPreferences = {
  preferredStyles: [],
  preferredColors: [],
  preferredClothing: [],
  commonOccasions: [],
};

const DRAFT_KEY_PREFIX = 'closette.onboarding.';

function draftKey(userId: string) {
  return `${DRAFT_KEY_PREFIX}${userId}`;
}

type StoredOnboardingDraft = {
  step: number;
  preferences: UserPreferences;
};

interface OnboardingContextType {
  preferences: UserPreferences;
  step: number;
  hydrated: boolean;
  setStep: (nextStep: number) => void;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  saveStep: (nextStep: number, updates?: Partial<UserPreferences>) => void;
  resetPreferences: () => void;
  clearDraft: () => Promise<void>;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(
  undefined,
);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [preferences, setPreferences] =
    useState<UserPreferences>(defaultPreferences);
  const [step, setStepState] = useState(1);
  const [hydratedUserId, setHydratedUserId] = useState<string | null>(null);
  const hydrated = userId === null || hydratedUserId === userId;

  useEffect(() => {
    let mounted = true;
    if (!userId) {
      return;
    }

    AsyncStorage.getItem(draftKey(userId))
      .then((raw) => {
        if (!mounted) return;
        if (!raw) {
          setPreferences(defaultPreferences);
          setStepState(1);
          setHydratedUserId(userId);
          return;
        }
        try {
          const parsed = JSON.parse(raw) as Partial<StoredOnboardingDraft>;
          const nextStep =
            typeof parsed.step === 'number' && parsed.step >= 1 && parsed.step <= 6
              ? parsed.step
              : 1;
          setPreferences({
            ...defaultPreferences,
            ...(parsed.preferences ?? {}),
          });
          setStepState(nextStep);
        } catch {
          setPreferences(defaultPreferences);
          setStepState(1);
        } finally {
          setHydratedUserId(userId);
        }
      })
      .catch(() => {
        if (!mounted) return;
        setPreferences(defaultPreferences);
        setStepState(1);
        setHydratedUserId(userId);
      });

    return () => {
      mounted = false;
    };
  }, [userId]);

  const persist = useCallback(
    (nextStep: number, nextPrefs: UserPreferences) => {
      if (!userId) return;
      const payload: StoredOnboardingDraft = {
        step: nextStep,
        preferences: nextPrefs,
      };
      void AsyncStorage.setItem(draftKey(userId), JSON.stringify(payload)).catch(
        () => undefined,
      );
    },
    [userId],
  );

  const setStep = useCallback(
    (nextStep: number) => {
      setStepState(nextStep);
      setPreferences((current) => {
        persist(nextStep, current);
        return current;
      });
    },
    [persist],
  );

  const updatePreferences = useCallback(
    (updates: Partial<UserPreferences>) => {
      setPreferences((current) => {
        const merged = { ...current, ...updates };
        persist(step, merged);
        return merged;
      });
    },
    [persist, step],
  );

  const saveStep = useCallback(
    (nextStep: number, updates?: Partial<UserPreferences>) => {
      setStepState(nextStep);
      setPreferences((current) => {
        const merged = updates ? { ...current, ...updates } : current;
        persist(nextStep, merged);
        return merged;
      });
    },
    [persist],
  );

  const resetPreferences = useCallback(() => {
    setPreferences(defaultPreferences);
    setStepState(1);
  }, []);

  const clearDraft = useCallback(async () => {
    setPreferences(defaultPreferences);
    setStepState(1);
    if (!userId) return;
    await AsyncStorage.removeItem(draftKey(userId)).catch(() => undefined);
  }, [userId]);

  return (
    <OnboardingContext.Provider
      value={{
        preferences,
        step,
        hydrated,
        setStep,
        updatePreferences,
        saveStep,
        resetPreferences,
        clearDraft,
      }}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);

  if (!context) {
    throw new Error('useOnboarding must be used inside an OnboardingProvider');
  }

  return context;
}
