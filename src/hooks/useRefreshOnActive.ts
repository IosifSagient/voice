import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

// The standard refresh trigger for task lists: runs the latest callback on
// screen focus (which includes mount) and when the app returns from background.
// Focus doesn't fire on foreground, so both are needed. The only hook that
// imports @react-navigation; other hooks use this one instead.
export function useRefreshOnActive(callback: () => void) {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });

  useFocusEffect(
    useCallback(() => {
      latest.current();
    }, []),
  );

  // Only after a real background: Face ID and Notification Center go
  // active → inactive → active without leaving the app.
  useEffect(() => {
    let wentToBackground = false;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        wentToBackground = true;
      } else if (nextState === 'active' && wentToBackground) {
        wentToBackground = false;
        latest.current();
      }
    });
    return () => sub.remove();
  }, []);
}
