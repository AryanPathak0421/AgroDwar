import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useApp } from './state/AppState';

const EVERY = 30_000;

/** Asks for news about bookings when the page opens, and again while it stays open. */
export function useFresh() {
  const { refresh } = useApp();
  useFocusEffect(
    useCallback(() => {
      refresh();
      const timer = setInterval(refresh, EVERY);
      return () => clearInterval(timer);
    }, [refresh]),
  );
}
