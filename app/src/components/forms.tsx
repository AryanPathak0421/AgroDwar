import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Dialog } from './Dialog';
import { Coupon, discountFor, PriceLine, rupees, sumOf } from '../pricing';
import { AddressInput, useApp } from '../state/AppState';
import { colors, fonts } from '../theme';
import { useAction } from '../useAction';
import type { BookingInput, PaymentInput } from '../api';
import { FoundPlace, hasMaps } from '../maps';
import { useCatalog } from '../state/Catalog';
import Icon from './Icon';
import PrimaryButton from './PrimaryButton';
import {
  Card,
  Chips,
  Field,
  Note,
  Option,
  OptionList,
  SectionTitle,
} from './ui';

/** Title, then the address in use, or the form when there is none yet. */
export function AddressSection({ title }: { title: string }) {
  const navigation = useNavigation<any>();
  const { address } = useApp();
  return (
    <>
      <View style={s.addressTitle}>
        <SectionTitle icon="pin" tone="red" title={title} />
        {address && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change"
            hitSlop={10}
            onPress={() => navigation.navigate('Addresses')}
          >
            <Text style={s.link}>Change</Text>
          </Pressable>
        )}
      </View>
      {address ? (
        <Card style={s.saved}>
          <Icon name="pin" size={22} color={colors.greenIcon} />
          <View style={s.savedBody}>
            <Text style={s.strong}>{address.kind}</Text>
            <Text style={s.addressText}>{addressLine(address)}</Text>
          </View>
        </Card>
      ) : (
        <AddressForm />
      )}
    </>
  );
}

export const addressLine = (a: AddressInput) =>
  `${a.line}, ${a.city} - ${a.pin}`;

/** `found` fills the form with a place from the map; the house number is still to be typed. */
export function AddressForm({ found, onSaved }: { found?: FoundPlace; onSaved?: () => void }) {
  const navigation = useNavigation<any>();
  const { addAddress } = useApp();
  const { busy, run } = useAction();
  const [kind, setKind] = useState('Home');
  const [house, setHouse] = useState('');
  const [line, setLine] = useState(found?.line ?? '');
  const [city, setCity] = useState(found?.city ?? '');
  const [pin, setPin] = useState(found?.pin ?? '');

  const save = () => {
    if (!line.trim() || !city.trim() || pin.length !== 6) {
      Dialog.alert(
        'Check the address',
        'Fill every box. PIN code has 6 digits.',
        undefined,
        { icon: 'pin' },
      );
      return;
    }
    run(async () => {
      await addAddress({
        kind,
        line: [house.trim(), line.trim()].filter(Boolean).join(', '),
        city: city.trim(),
        pin,
        ...(found && { lat: found.lat, lng: found.lng }),
      });
      onSaved?.();
    });
  };

  return (
    <Card>
      <Chips
        wrap
        options={['Home', 'Farm', 'Office']}
        value={kind}
        onChange={setKind}
      />
      {found && (
        <Field
          label="House, flat or farm"
          placeholder="For example, 24 or Ram's farm"
          maxLength={60}
          value={house}
          onChangeText={setHouse}
        />
      )}
      <Field
        label="Address"
        maxLength={found ? 138 : 200}
        placeholder="House no, street or village"
        value={line}
        onChangeText={setLine}
      />
      <Field
        label="City or district"
        placeholder="For example, Indore"
        value={city}
        onChangeText={setCity}
      />
      <Field
        label="PIN code"
        placeholder="452001"
        keyboardType="number-pad"
        maxLength={6}
        value={pin}
        onChangeText={v => setPin(v.replace(/\D/g, ''))}
      />
      {hasMaps() && (
        <PrimaryButton
          variant="outline"
          icon="map"
          label={found ? 'Change the place on the map' : 'Choose on the map'}
          style={s.gap}
          onPress={() => navigation.navigate('Map')}
        />
      )}
      <PrimaryButton label="Save address" busy={busy} style={s.gap} onPress={save} />
    </Card>
  );
}

const paymentOptions: Option[] = [
  {
    id: 'UPI',
    title: 'UPI',
    text: 'Google Pay, PhonePe, Paytm',
    icon: 'upi',
    tone: 'blue',
  },
  {
    id: 'Card',
    title: 'Card',
    text: 'Credit or debit card',
    icon: 'card',
    tone: 'purple',
  },
  {
    id: 'Net banking',
    title: 'Net banking',
    text: 'All major banks',
    icon: 'bank',
    tone: 'yellow',
  },
  {
    id: 'Cash',
    title: 'Cash',
    text: 'Pay at the time of delivery or service',
    icon: 'cash',
    tone: 'green',
  },
];

export function PaymentPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (method: string) => void;
}) {
  const { payOnline } = useCatalog().settings;
  return (
    <>
      <SectionTitle icon="card" tone="purple" title="Payment" />
      <OptionList options={payOnline ? paymentOptions : paymentOptions.filter(o => o.id === 'Cash')} value={value} onChange={onChange} />
      <Note text={payOnline ? 'Online payments go through Razorpay, on the next page. We never see your card or UPI PIN.' : 'You pay when it is delivered or done. Online payment is not open yet.'} />
    </>
  );
}

/** How the person wants to pay; only cash while the server takes no online payments. */
export function usePayMethod() {
  const { payOnline } = useCatalog().settings;
  const [method, setMethod] = useState('UPI');
  return [payOnline ? method : 'Cash', setMethod] as const;
}

const usesCoupon = (bill: PriceLine[], name: string) =>
  bill.some(line => line.label === `Coupon ${name}`);
/** A coupon that works once is gone after the first booking that was not cancelled. */
export const couponUsed = (bookings: { cancelled?: boolean; bill: PriceLine[] }[], name: string) =>
  bookings.some(b => !b.cancelled && usesCoupon(b.bill, name));

/**
 * Payment, coupon and price details: the last part of every booking form.
 * `section` goes on the page; `payment` is sent with the booking.
 */
export function usePayment({
  lines,
  coupons,
  couponBase,
}: {
  lines: PriceLine[];
  coupons: Coupon[];
  /** Amount the coupon applies to; the sum of `lines` when left out. */
  couponBase?: number;
}) {
  const [method, setMethod] = usePayMethod();
  const { bookings } = useApp();
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const base = couponBase ?? sumOf(lines);
  // The newest rules: the coupon may have changed or ended while this page was open.
  const current = coupons.find(c => c.name === coupon) ?? null;
  const discount = discountFor(current, base);
  const bill =
    current && discount > 0
      ? [...lines, { label: `Coupon ${current.name}`, amount: -discount }]
      : lines;

  const apply = (value: string) => {
    const found = coupons.find(c => c.name === value.trim().toUpperCase());
    if (!found) {
      Dialog.alert('Coupon not found', 'Check the code and try again.', undefined, { icon: 'coupon' });
    } else if (base < found.min) {
      Dialog.alert('Coupon not applied', `Needs ${rupees(found.min)} or more.`, undefined, { icon: 'coupon' });
    } else if (found.once && couponUsed(bookings, found.name)) {
      Dialog.alert('Coupon not applied', 'You have already used this coupon.', undefined, { icon: 'coupon' });
    } else {
      setCoupon(found.name);
      setCode(found.name);
    }
  };

  const section = (
    <>
      <PaymentPicker value={method} onChange={setMethod} />

      <SectionTitle icon="coupon" tone="red" title="Coupon" />
      <Card>
        <View style={s.couponRow}>
          <View style={s.flex}>
            <Field
              label="Coupon code"
              placeholder="Enter code"
              autoCapitalize="characters"
              value={code}
              onChangeText={setCode}
            />
          </View>
          <PrimaryButton
            variant="outline"
            label="Apply"
            style={s.applyButton}
            onPress={() => apply(code)}
          />
        </View>
        {coupons.map(c => (
          <View key={c.name} style={s.coupon}>
            <View style={s.flex}>
              <View style={s.code}>
                <Text style={s.codeText}>{c.name}</Text>
              </View>
              <Text style={s.small}>{c.text}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Apply ${c.name}`}
              hitSlop={10}
              onPress={() => apply(c.name)}
            >
              <Text style={s.link}>
                {coupon === c.name ? 'Applied' : 'Apply'}
              </Text>
            </Pressable>
          </View>
        ))}
      </Card>
      <PriceDetails lines={bill} />
    </>
  );
  const total = sumOf(bill);
  const payment: PaymentInput = {
    payment: method,
    total,
    ...(current && discount > 0 && { coupon: current.name }),
  };
  return { payment, total, section };
}

export function PriceDetails({ lines }: { lines: PriceLine[] }) {
  return (
    <>
      <SectionTitle icon="receipt" tone="purple" title="Price details" />
      <BillCard lines={lines} />
    </>
  );
}

export function BillCard({ lines }: { lines: PriceLine[] }) {
  return (
    <Card style={s.priceCard}>
      <>
        {lines.map((l, i) => (
          <View key={l.label} style={[s.priceRow, i > 0 && s.priceLine]}>
            <Text style={s.priceLabel}>{l.label}</Text>
            <Text style={s.strong}>
              {l.amount < 0 ? `-${rupees(-l.amount)}` : rupees(l.amount)}
            </Text>
          </View>
        ))}
        <View style={s.total}>
          <Text style={s.strong}>Total</Text>
          <Text style={s.totalAmount}>{rupees(sumOf(lines))}</Text>
        </View>
      </>
    </Card>
  );
}

/** Final button of every form. */
export function SubmitButton({
  label,
  total,
  missing,
  busy,
  onPress,
}: {
  label: string;
  /** Shown after the label. */
  total?: number;
  /** Text shown on the disabled button while something is missing. */
  missing?: string | false;
  busy?: boolean;
  onPress: () => void;
}) {
  const { address } = useApp();
  const blocked = missing || (!address && 'Add address to continue');
  return (
    <PrimaryButton
      disabled={!!blocked}
      busy={busy}
      label={blocked || (total ? `${label}, ${rupees(total)}` : label)}
      onPress={onPress}
    />
  );
}

const newKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Books at the chosen address and opens the confirmation. */
export function useBook() {
  const navigation = useNavigation<any>();
  const { address, book: send } = useApp();
  const { refresh } = useCatalog();
  const { busy, run } = useAction();
  /** The same details sent again, as after a lost answer, carry the same key. */
  const last = useRef({ text: '', key: '' });
  const book = (input: BookingInput, payment?: PaymentInput, onBooked?: () => void) =>
    run(
      async () => {
        const text = JSON.stringify([input, payment, address?.id]);
        if (last.current.text !== text) {
          last.current = { text, key: newKey() };
        }
        const id = await send(input, last.current.key, payment);
        onBooked?.();
        navigation.reset({
          index: 1,
          routes: [{ name: 'Tabs' }, { name: 'Done', params: { id, pay: !!payment && payment.payment !== 'Cash' } }],
        });
      },
      error => {
        if (error.status === 409 || error.status === 400) {
          // A price, coupon or item has changed; show the new one.
          refresh();
        }
        Dialog.alert('Not booked yet', error.message, undefined, { icon: 'calendarRemove' });
      },
    );
  return { busy, book };
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap: { marginTop: 12 },
  addressTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addressText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  saved: { flexDirection: 'row', alignItems: 'center' },
  savedBody: { flex: 1, marginHorizontal: 10 },
  strong: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  small: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.accent },
  couponRow: { marginTop: -11, flexDirection: 'row', alignItems: 'flex-end' },
  applyButton: { width: 80, marginLeft: 10 },
  coupon: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
  },
  code: {
    alignSelf: 'flex-start',
    marginBottom: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.selected,
  },
  codeText: { fontFamily: fonts.bold, fontSize: 11.8, color: colors.brand },
  priceRow: {
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  priceLine: { borderTopWidth: 1, borderTopColor: colors.line },
  priceLabel: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  priceCard: { paddingTop: 7 },
  total: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.selected,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalAmount: {
    fontFamily: fonts.bold,
    fontSize: 20,
    lineHeight: 28,
    color: colors.brand,
  },
});
