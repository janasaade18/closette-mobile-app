import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { initPaymentSheet, initStripe, PaymentSheetError, presentPaymentSheet } from '@stripe/stripe-react-native';

import { Closet } from '@/constants/theme';

/** Ivory with navy, like the other sheets in the app. */
const appearance = {
  colors: {
    primary: Closet.ink,
    background: Closet.ivory,
    componentBackground: Closet.paper,
    componentBorder: Closet.linen,
    componentDivider: Closet.linen,
    primaryText: Closet.ink,
    secondaryText: Closet.mutedInk,
    componentText: Closet.ink,
    placeholderText: Closet.mutedInk,
    icon: Closet.mutedInk,
  },
  shapes: { borderRadius: 14, borderWidth: 1 },
  primaryButton: {
    colors: { background: Closet.ink, text: Closet.ivory },
    shapes: { borderRadius: 27 },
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
