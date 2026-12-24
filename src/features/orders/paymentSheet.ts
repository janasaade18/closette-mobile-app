import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { initPaymentSheet, initStripe, PaymentSheetError, presentPaymentSheet } from '@stripe/stripe-react-native';

import { Colors } from '@/constants/theme';

const theme = Colors.light;

/** The same navy, white and grey as the rest of Closette. */
const appearance = {
  colors: {
    primary: theme.primary,
    background: theme.canvas,
    componentBackground: theme.backgroundElement,
    componentBorder: theme.border,
    componentDivider: theme.border,
    primaryText: theme.primary,
    secondaryText: theme.textSecondary,
    componentText: theme.primary,
    placeholderText: theme.textSecondary,
    icon: theme.textSecondary,
  },
  shapes: { borderRadius: 14, borderWidth: 1 },
  primaryButton: {
    colors: { background: theme.primary, text: theme.onPrimary },
    shapes: { borderRadius: 24 },
  },
};

/**
 * Slides Stripe's card form up over the checkout and resolves once it's gone.
 * The card goes straight to Stripe: we never see it. "paid" here only means
 * the form finished, so ask our server before telling anyone they've paid.
 */
export async function payInSheet(input: {
  clientSecret: string;
  publishableKey: string;
  customerName: string;
}): Promise<{ paid: boolean; message: string | null }> {
  await initStripe({
    publishableKey: input.publishableKey,
    urlScheme: Constants.appOwnership === 'expo' ? Linking.createURL('/--/') : Linking.createURL(''),
  });
  const ready = await initPaymentSheet({
    merchantDisplayName: 'Closette',
    paymentIntentClientSecret: input.clientSecret,
    defaultBillingDetails: { name: input.customerName },
    // Where a bank's own check returns to. The cart is already open there.
    returnURL: Linking.createURL('/cart'),
    style: 'alwaysLight',
    appearance,
  });
  if (ready.error) return { paid: false, message: ready.error.message };

  const { error } = await presentPaymentSheet();
  if (!error) return { paid: true, message: null };
  return { paid: false, message: error.code === PaymentSheetError.Canceled ? null : error.message };
}
