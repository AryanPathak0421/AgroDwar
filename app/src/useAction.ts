import { useCallback, useRef, useState } from 'react';
import { Dialog } from './components/Dialog';
import { ApiError, LoginEnded } from './api';

const showAlert = (error: ApiError) => Dialog.alert('Please try again', error.message);

/** Runs one server action at a time. `busy` is true meanwhile; a failure is shown to the person. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(
    async (action: () => Promise<void>, onError: (error: ApiError) => void = showAlert) => {
      if (running.current) {
        return;
      }
      running.current = true;
      setBusy(true);
      try {
        await action();
      } catch (error) {
        if (!(error instanceof ApiError)) {
          throw error;
        }
        // An ended login is announced once for the whole app, see App.tsx.
        if (!(error instanceof LoginEnded)) {
          onError(error);
        }
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [],
  );
  return { busy, run };
}
