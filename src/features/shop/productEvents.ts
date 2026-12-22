import type { ProductEventSource, ProductEventType } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

/**
 * Append-only product event logger. Fire-and-forget; never blocks UI.
 * Brand ID is resolved server-side by the product_events_set_brand trigger.
 */
export async function logProductEvent(
  productId: string,
  eventType: ProductEventType,
  source?: ProductEventSource,
): Promise<void> {
  if (!isUuid(productId)) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const { error } = await supabase.from('product_events').insert({
      product_id: productId,
      event_type: eventType,
      source: source ?? null,
    });
    if (error) {
      console.warn(`Could not log ${eventType} event`, error.message);
    }
  } catch (err) {
    console.warn(`Could not log ${eventType} event`, err);
  }
}

export async function logProductEventsBatch(
  productIds: string[],
  eventType: ProductEventType,
  source?: ProductEventSource,
): Promise<void> {
  const unique = Array.from(new Set(productIds.filter((id) => isUuid(id))));
  if (unique.length === 0) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const rows = unique.map((productId) => ({
      product_id: productId,
      event_type: eventType,
      source: source ?? null,
    }));
    const { error } = await supabase.from('product_events').insert(rows);
    if (error) {
      console.warn(`Could not log ${eventType} events`, error.message);
    }
  } catch (err) {
    console.warn(`Could not log ${eventType} events`, err);
  }
}
