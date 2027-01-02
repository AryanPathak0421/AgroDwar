import React, { useCallback, useEffect, useRef } from 'react';
import RazorpayCheckout from 'react-native-razorpay';
import { Dialog } from './Dialog';
import { Booking, dueOf } from '../data/bookings';
import { Note } from './ui';
import { rupees } from '../pricing';
import { useApp } from '../state/AppState';
import { useCatalog } from '../state/Catalog';
import { colors } from '../theme';
import { useAction } from '../useAction';
import PrimaryButton from './PrimaryButton';

const METHOD: Record<string, string> = { UPI: 'upi', Card: 'card', 'Net banking': 'netbanking' };

/** Pays what is still open of a booking. `auto` opens the payment page once by itself. */
export default function PayButton({
  booking: b,
  auto,
  style,
}: {
  booking: Booking;
  auto?: boolean;
  style?: React.ComponentProps<typeof PrimaryButton>['style'];
}) {
  const { startPayment, checkPayment, payCash } = useApp();
  const { settings } = useCatalog();
  const { busy, run } = useAction();
  const due = settings.payOnline ? dueOf(b) : 0;
  const { id, title, payment } = b;
  const pay = useCallback(
    () =>
      run(async () => {
        const order = await startPayment(id);
        if (!order) {
          return;
        }
        const closed = await RazorpayCheckout.open({
          key: order.key,
          order_id: order.id,
          amount: order.amount,
          currency: 'INR',
          name: 'Agro Total',
          description: `${title}, ${id}`,
          prefill: { name: order.name, contact: `+91${order.mobile}`, method: METHOD[payment ?? ''] },
          theme: { color: colors.brand },
        }).then(
          () => 'paid',
          () => 'stopped',
        );
        // The server asks Razorpay, also when the page was closed: the money may have moved.
        if (!(await checkPayment(id))) {
          Dialog.alert(
            closed === 'paid' ? 'Checking your payment' : 'Not paid yet',
            closed === 'paid'
              ? 'It will show here in a few minutes. Please do not pay again.'
              : `Your booking ${id} is saved. You can pay later from its page.`,
            undefined,
            { icon: closed === 'paid' ? 'clock' : 'card', tone: closed === 'paid' ? 'blue' : 'yellow' },
          );
        }
      }),
    [run, startPayment, checkPayment, id, title, payment],
  );
  const opened = useRef(false);
  useEffect(() => {
    if (auto && due > 0 && !opened.current) {
      opened.current = true;
      pay();
    }
  }, [auto, due, pay]);
  return (
    <>
      {b.awaitingPayment && !b.cancelled && (
        <Note text="The vendor gets your booking when it is paid, or when you choose cash. After one day without either it is cancelled." />
      )}
      {due > 0 && <PrimaryButton label={`Pay ${rupees(due)} online`} busy={busy} style={style} onPress={pay} />}
      {b.awaitingPayment && !b.cancelled && (
        <PrimaryButton variant="outline" label="Pay cash instead" busy={busy} style={style} onPress={() => run(() => payCash(id))} />
      )}
    </>
  );
}
