import { useState } from 'react';
import { Dialog } from '../components/Dialog';
import { api, ApiError } from '../api';

/** Asks the server for an OTP. `work` gives false when it was not sent, and says why. */
export function useOtp() {
  const [busy, setBusy] = useState(false);
  const work = async (mobile: string) => {
    setBusy(true);
    try {
      await api.sendOtp(mobile);
      return true;
    } catch (error) {
      if (!(error instanceof ApiError)) {
        throw error;
      }
      Dialog.alert('OTP not sent', error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { work, busy };
}
