/** Shopping happens in the phone app. This keeps Stripe's phone library out of the portal. */
export async function payInSheet(_input: {
  clientSecret: string;
  publishableKey: string;
  customerName: string;
}): Promise<{ paid: boolean; message: string | null }> {
  return { paid: false, message: 'Pay in the Closette phone app.' };
}
