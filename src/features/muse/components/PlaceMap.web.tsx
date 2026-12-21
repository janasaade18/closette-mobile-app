import { Text, View, type StyleProp, type ViewStyle } from 'react-native';

type MapProps = {
  style?: StyleProp<ViewStyle>;
  [key: string]: unknown;
};

export default function MapView({ style }: MapProps) {
  return (
    <View style={style}>
      <Text>Map isn&apos;t available on web.</Text>
    </View>
  );
}

export function Marker(_props: Record<string, unknown>) {
  return null;
}
