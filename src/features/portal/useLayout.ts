import { useWindowDimensions } from 'react-native';

export const PORTAL_MAX_WIDTH = 1100;
export const PORTAL_FORM_MAX_WIDTH = 720;

export function usePortalLayout() {
  const { width } = useWindowDimensions();
  return { isWide: width >= 1024 };
}
