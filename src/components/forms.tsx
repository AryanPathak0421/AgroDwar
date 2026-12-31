import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BookingDraft } from '../data/bookings';
import { Coupon, discountFor, PriceLine, rupees, sumOf } from '../pricing';
import { AddressInput, useApp } from '../state/AppState';
import { colors, fonts } from '../theme';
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

export function AddressForm({ onSaved }: { onSaved?: () => void }) {
  const { addAddress } = useApp();
  const [kind, setKind] = useState('Home');
  const [line, setLine] = useState('');
  const [city, setCity] = useState('');
  const [pin, setPin] = useState('');

  const save = () => {
    if (!line.trim() || !city.trim() || pin.length !== 6) {
      Alert.alert(
        'Check the address',
        'Fill every box. PIN code has 6 digits.',
      );
      return;
    }
    addAddress({ kind, line: line.trim(), city: city.trim(), pin });
    onSaved?.();
  };

  return (
    <Card>
      <Chips
        wrap
        options={['Home', 'Farm', 'Office']}
        value={kind}
        onChange={setKind}
      />
      <Field
        label="Address"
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
      <PrimaryButton
        variant="outline"
        icon="crosshairs"
        label="Add my current location"
        style={s.gap}
        onPress={() =>
          Alert.alert(
            'Not connected yet',
            'Location is not part of this frontend yet.',
          )
        }
      />
      <PrimaryButton label="Save address" style={s.gap} onPress={save} />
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
  return (
    <>
      <SectionTitle icon="card" tone="purple" title="Payment" />
      <OptionList options={paymentOptions} value={value} onChange={onChange} />
      <Note text="Test version: no real money will be charged." />
    </>
  );
}

/**
 * Payment, coupon and price details: the last part of every booking form.
 * `section` goes on the page; the rest goes into the booking.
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
  const [method, setMethod] = useState('UPI');
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState<Coupon | null>(null);
  const base = couponBase ?? sumOf(lines);
  const discount = discountFor(coupon, base);
  const bill =
    coupon && discount > 0
      ? [...lines, { label: `Coupon ${coupon.code}`, amount: -discount }]
      : lines;

  const apply = (value: string) => {
    const found = coupons.find(c => c.code === value.trim().toUpperCase());
    if (!found) {
      Alert.alert('Coupon not found', 'Check the code and try again.');
    } else if (base < found.min) {
      Alert.alert('Coupon not applied', `Needs ${rupees(found.min)} or more.`);
    } else {
      setCoupon(found);
      setCode(found.code);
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
          <View key={c.code} style={s.coupon}>
            <View style={s.flex}>
              <View style={s.code}>
                <Text style={s.codeText}>{c.code}</Text>
              </View>
              <Text style={s.small}>{c.text}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Apply ${c.code}`}
              hitSlop={10}
              onPress={() => apply(c.code)}
            >
              <Text style={s.link}>
                {coupon?.code === c.code ? 'Applied' : 'Apply'}
              </Text>
            </Pressable>
          </View>
        ))}
      </Card>
      <PriceDetails lines={bill} />
    </>
  );
  return { method, bill, total: sumOf(bill), section };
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
  onPress,
}: {
  label: string;
  /** Shown after the label. */
  total?: number;
  /** Text shown on the disabled button while something is missing. */
  missing?: string | false;
  onPress: () => void;
}) {
  const { address } = useApp();
  const blocked = missing || (!address && 'Add address to continue');
  return (
    <PrimaryButton
      disabled={!!blocked}
      label={blocked || (total ? `${label}, ${rupees(total)}` : label)}
      onPress={onPress}
    />
  );
}

/** Saves a sample booking with the chosen address and opens its confirmation. */
export function useBook() {
  const navigation = useNavigation<any>();
  const { address, book } = useApp();
  return (draft: Omit<BookingDraft, 'address'>) => {
    if (!address) {
      return;
    }
    const id = book({ ...draft, address: addressLine(address) });
    navigation.reset({
      index: 1,
      routes: [{ name: 'Tabs' }, { name: 'Done', params: { id } }],
    });
  };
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
