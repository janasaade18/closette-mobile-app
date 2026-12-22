import { useEffect, useRef } from 'react';

import { supabase } from '@/lib/supabase';

/**
 * Subscribes to Supabase Realtime postgres_changes for one or more public tables
 * and invokes `onChange` (debounced) whenever any row changes, keeping views live
 * without manual refresh.
 */
export function useRealtimeRefresh(options: {
  channel: string;
  tables: string[];
  onChange: () => void;
  enabled?: boolean;
  debounceMs?: number;
}) {
  const { channel, tables, onChange, enabled = true, debounceMs = 250 } = options;
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tablesKey = tables.join(',');

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!enabled || !tablesKey) return;
    const list = tablesKey.split(',').filter(Boolean);
    if (list.length === 0) return;

    const trigger = () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        onChangeRef.current();
      }, debounceMs);
    };

    const sub = supabase.channel(`${channel}:${Date.now()}`);
    for (const table of list) {
      sub.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        trigger,
      );
    }
    sub.subscribe();

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      void supabase.removeChannel(sub);
    };
  }, [channel, tablesKey, enabled, debounceMs]);
}
