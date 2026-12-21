import { Alert, Linking } from 'react-native';

import { supabase } from '@/lib/supabase';

export type BuySource = 'shop' | 'home' | 'featured' | 'brand_page' | 'miroir';

export function isSafeBuyUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.length <= 2048 && /^https:\/\/\S+$/i.test(trimmed);
}

async function logBuyClick(productId: string, source: BuySource) {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const { error } = await supabase.from('product_events').insert({
      product_id: productId,
      event_type: 'buy_click',
      source,
    });
    if (error) console.warn('Could not log buy click', error.message);
  } catch (err) {
    console.warn('Could not log buy click', err);
  }
}

export async function openBuyLink(
  product: { id: string; affiliateUrl: string | null },
  source: BuySource,
): Promise<boolean> {
  if (!isSafeBuyUrl(product.affiliateUrl)) return false;
  const url = product.affiliateUrl!.trim();
  void logBuyClick(product.id, source);
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open link", 'Try again later.');
  }
  return true;
}
