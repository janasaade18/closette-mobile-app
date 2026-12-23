import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

/**
 * Where Stripe sends people after the payment page, inside the app's browser.
 * It only tells them to close it: the app checks the payment with our server.
 */
export default function PaymentDoneScreen() {
  const { result } = useLocalSearchParams<{ result?: string }>();
  const paid = result === 'paid';
  return (
    <View style={styles.page}>
      <Text style={styles.wordmark}>Closette</Text>
      <Text style={styles.title}>{paid ? 'Thank you' : 'Payment not finished'}</Text>
      <Text style={styles.body}>
        {paid
          ? 'You can close this window. Closette will confirm your order.'
          : 'Nothing was charged. You can close this window and try again in the app.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
    backgroundColor: Colors.light.canvas,
  },
  wordmark: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.textSecondary },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary, textAlign: 'center' },
  body: {
    fontFamily: Typeface.body,
    fontSize: 17,
    lineHeight: 25,
    color: Colors.light.textSecondary,
    textAlign: 'center',
    maxWidth: 340,
  },
});
