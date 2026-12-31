import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AddressSection, SubmitButton, useBook, usePayment } from '../components/forms';
import Icon from '../components/Icon';
import { Card, CheckRow, Chips, Field, Hero, OptionList, Screen, SectionTitle, Segmented, Stepper } from '../components/ui';
import type { Option } from '../components/ui';
import { Machine, machines } from '../data/machines';
import type { RootStackParamList } from '../navigation/types';
import { coupons, nextDays, PriceLine, rupees, timeSlots } from '../pricing';
import { colors, fonts, shadow } from '../theme';

type Props<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;
const ASAP = 'As soon as possible';
const whenText = (day: string, slot: string) => (day === ASAP ? ASAP : `${day}, ${slot}`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/* ---------- AMC ---------- */

type Period = 'Monthly' | 'Quarterly' | 'Yearly';
type Plan = {
  name: string;
  visits: number;
  price: Record<Period, number>;
  save: Record<Period, number>;
  points: string[];
};
const plans: Plan[] = [
  { name: 'Basic Care', visits: 2, price: { Monthly: 799, Quarterly: 2277, Yearly: 8150 }, save: { Monthly: 0, Quarterly: 120, Yearly: 1438 }, points: ['Watering check', 'Pruning and cleaning', 'Visit report'] },
  { name: 'Standard Care', visits: 4, price: { Monthly: 1499, Quarterly: 4272, Yearly: 15290 }, save: { Monthly: 0, Quarterly: 225, Yearly: 2698 }, points: ['Everything in Basic', 'Fertilizer included', 'Pest control', 'Same gardener'] },
  { name: 'Premium Care', visits: 8, price: { Monthly: 2799, Quarterly: 7977, Yearly: 28550 }, save: { Monthly: 0, Quarterly: 420, Yearly: 5038 }, points: ['Everything in Standard', 'Plant replacement', 'Seasonal flowers', 'Priority support'] },
];

export function AmcScreen() {
  const [days] = useState(() => nextDays(7));
  const [period, setPeriod] = useState<Period>('Yearly');
  const [name, setName] = useState('Standard Care');
  const [day, setDay] = useState(days[0]);
  const plan = plans.find(p => p.name === name)!;
  const book = useBook();
  const pay = usePayment({
    coupons: coupons.garden,
    lines: [{ label: `${plan.name} (${period})`, amount: plan.price[period] }],
  });
  const visitsTotal = plan.visits * { Monthly: 1, Quarterly: 3, Yearly: 12 }[period];
  const start = () =>
    book({
      kind: 'amc',
      title: `${plan.name} AMC`,
      when: `Starts ${day}`,
      payment: pay.method,
      details: [['Plan', period], ['Total visits', String(visitsTotal)]],
      bill: pay.bill,
      visitsTotal,
      again: { route: 'Amc' },
    });
  return (
    <Screen
      title="AMC Plans"
      footer={<SubmitButton label="Start plan" total={pay.total} onPress={start} />}
    >
      <Hero
        photo={require('../assets/photos/amcphoto.jpg')}
        title="Your garden, cared for all year"
        text="A trained gardener, and a report after every visit"
        tags={['Fixed price', 'Renew any time']}
      />
      <View style={s.gapBig}>
        <Segmented
          options={['Monthly', 'Quarterly', 'Yearly']}
          value={period}
          onChange={v => setPeriod(v as Period)}
        />
      </View>
      {plans.map((p, i) => {
        const active = p.name === name;
        return (
          <Pressable
            key={p.name}
            accessibilityRole="radio"
            accessibilityLabel={p.name}
            accessibilityState={{ selected: active }}
            onPress={() => setName(p.name)}
            style={[s.plan, i === 0 && s.gapBig, active && s.planActive]}
          >
            <View style={s.row}>
              <Text style={s.planName}>{p.name}</Text>
              <Icon
                name={active ? 'radioOn' : 'radioOff'}
                size={22}
                color={active ? colors.accent : colors.muted}
              />
            </View>
            <View style={[s.row, s.planPriceRow]}>
              <Text style={s.planPrice}>{rupees(p.price[period])}</Text>
              <Text style={s.planVisits}>{p.visits} visits a month</Text>
              {p.save[period] > 0 && (
                <View style={s.saveTag}>
                  <Text style={s.saveText}>Save {rupees(p.save[period])}</Text>
                </View>
              )}
            </View>
            {p.points.map(x => (
              <View key={x} style={[s.row, s.point]}>
                <Icon name="check" size={18} color={colors.accent} />
                <Text style={s.pointText}>{x}</Text>
              </View>
            ))}
          </Pressable>
        );
      })}
      <SectionTitle icon="calendar" tone="blue" title="Start date" />
      <Chips options={days} value={day} onChange={setDay} />
      <AddressSection title="Garden address" />
      {pay.section}
    </Screen>
  );
}

/* ---------- Rental ---------- */

export function RentalScreen({ navigation }: Props<'Rental'>) {
  return (
    <Screen title="Equipment Rental">
      <Hero
        photo={require('../assets/photos/field.jpg')}
        title="Machines for your farm"
        text="Rent by the hour, day, week or month"
        tags={['With driver', 'Delivered to your farm']}
      />
      <View style={s.listTop} />
      {machines.map(m => (
        <Pressable
          key={m.id}
          accessibilityRole="button"
          accessibilityLabel={m.name}
          onPress={() => navigation.navigate('Machine', { id: m.id })}
          style={s.machine}
        >
          <Image source={m.photo} style={s.machinePhoto} />
          <View style={s.flex}>
            <Text style={s.machineName}>{m.name}</Text>
            <Text style={s.small}>{m.owner}, {m.km} km</Text>
            <Text style={s.machinePrice}>{rupees(m.rates.Day)} per day</Text>
            <View style={[s.status, !m.available && s.statusOff]}>
              <Text style={[s.statusText, !m.available && s.statusTextOff]}>
                {m.available ? 'Available' : 'Booked'}
              </Text>
            </View>
          </View>
          <Icon name="chevronRight" size={22} color={colors.muted} />
        </Pressable>
      ))}
    </Screen>
  );
}

type RentUnit = keyof Machine['rates'];
const units: RentUnit[] = ['Hour', 'Day', 'Week', 'Month'];

export function MachineScreen({ route }: Props<'Machine'>) {
  const machine = machines.find(m => m.id === route.params.id) ?? machines[0];
  const [days] = useState(() => nextDays(7));
  const [unit, setUnit] = useState<RentUnit>('Day');
  const [count, setCount] = useState(1);
  const [driver, setDriver] = useState(true);
  const [delivery, setDelivery] = useState(true);
  const [day, setDay] = useState(days[0]);
  const [slot, setSlot] = useState(timeSlots[0]);

  const label = (u: RentUnit) => `${u}, ${rupees(machine.rates[u])}`;
  const driverDays = { Hour: Math.ceil(count / 8), Day: count, Week: count * 7, Month: count * 30 }[unit];
  const rent = machine.rates[unit] * count;
  const lines: PriceLine[] = [
    { label: `Rent (${count} x ${unit.toLowerCase()})`, amount: rent },
  ];
  if (driver) {
    lines.push({ label: `Operator (${plural(driverDays, 'day')})`, amount: machine.driver * driverDays });
  }
  if (delivery) {
    lines.push({ label: 'Delivery and pickup', amount: machine.delivery });
  }
  lines.push({ label: 'Refundable deposit', amount: machine.deposit });
  const book = useBook();
  const pay = usePayment({
    coupons: coupons.farm,
    couponBase: lines.reduce((t, l) => t + l.amount, 0) - machine.deposit,
    lines,
  });
  const request = () =>
    book({
      kind: 'rental',
      title: machine.name,
      itemId: machine.id,
      when: whenText(day, slot),
      vendor: machine.owner,
      payment: pay.method,
      details: [
        ['Rent period', plural(count, unit.toLowerCase())],
        ['Operator', driver ? 'Yes' : 'No'],
        ['Machine', delivery ? 'Delivered to you' : 'Self pickup'],
      ],
      bill: pay.bill,
      again: { route: 'Machine', params: { id: machine.id } },
    });

  return (
    <Screen
      title={machine.name}
      footer={
        <SubmitButton
          label="Request rental"
          total={pay.total}
          missing={!machine.available && 'Booked right now'}
          onPress={request}
        />
      }
    >
      <Image source={machine.photo} style={s.big} />
      <Text style={s.title}>{machine.name}</Text>
      <Text style={s.owner}>{machine.owner}, {machine.km} km away</Text>
      <View style={s.specs}>
        {machine.specs.map(x => (
          <View key={x} style={s.status}>
            <Text style={s.statusText}>{x}</Text>
          </View>
        ))}
      </View>
      <SectionTitle icon="clock" tone="yellow" title="Rent by" />
      <Chips
        wrap
        options={units.map(label)}
        value={label(unit)}
        onChange={v => setUnit(units.find(u => label(u) === v)!)}
      />
      <Card style={s.counter}>
        <Text style={s.counterText}>Number of {unit.toLowerCase()}s</Text>
        <Stepper value={count} min={1} onChange={setCount} />
      </Card>
      {machine.driver > 0 && (
        <Card style={s.checks}>
          <CheckRow label="Operator / driver" text={`${rupees(machine.driver)} per day`} checked={driver} onChange={setDriver} />
          <CheckRow label="Delivery and pickup" text={rupees(machine.delivery)} checked={delivery} onChange={setDelivery} />
        </Card>
      )}
      <SectionTitle icon="calendar" tone="blue" title="Select date" />
      <Chips options={[ASAP, ...days]} value={day} onChange={setDay} />
      {day !== ASAP && (
        <>
          <SectionTitle icon="clock" tone="yellow" title="Select time" />
          <Chips options={timeSlots} value={slot} onChange={setSlot} />
        </>
      )}
      <AddressSection title="Farm address" />
      {pay.section}
      <Text style={s.deposit}>
        The deposit is returned after the machine is checked. Damage or extra hours are charged
        separately.
      </Text>
    </Screen>
  );
}

/* ---------- Drone ---------- */

const sprays: (Option & { rate: number; name: string })[] = [
  { id: 'pesticide', name: 'Pesticide Spray', rate: 500, title: 'Pesticide Spray, ₹500 per acre', text: 'Even spray with less medicine and less water.', icon: 'spray', tone: 'green' },
  { id: 'fertilizer', name: 'Fertilizer Spray', rate: 450, title: 'Fertilizer Spray, ₹450 per acre', text: 'Liquid feed for standing crops.', icon: 'fertilizer', tone: 'green' },
  { id: 'orchard', name: 'Orchard Spray', rate: 800, title: 'Orchard Spray, ₹800 per acre', text: 'For mango, orange, guava and other fruit trees.', icon: 'tree', tone: 'green' },
  { id: 'protection', name: 'Crop Protection', rate: 550, title: 'Crop Protection, ₹550 per acre', text: 'Expert check and the right spray for your crop problem.', icon: 'shield', tone: 'green' },
];
const ACRES_PER_HECTARE = 2.471;

export function DroneScreen() {
  const [days] = useState(() => nextDays(7));
  const [spray, setSpray] = useState('pesticide');
  const [crop, setCrop] = useState('Wheat');
  const [unit, setUnit] = useState('Acre');
  const [area, setArea] = useState('');
  const [day, setDay] = useState(days[0]);
  const [slot, setSlot] = useState(timeSlots[0]);
  const chosen = sprays.find(x => x.id === spray)!;
  const size = Number(area) || 0;
  const acres = unit === 'Acre' ? size : size * ACRES_PER_HECTARE;
  const book = useBook();
  const pay = usePayment({
    coupons: coupons.farm,
    lines: [{ label: chosen.name, amount: Math.round(chosen.rate * acres) }],
  });
  const confirm = () =>
    book({
      kind: 'drone',
      title: `Drone ${chosen.name}`,
      when: whenText(day, slot),
      payment: pay.method,
      details: [['Crop', crop], ['Farm area', plural(size, unit.toLowerCase())]],
      bill: pay.bill,
      again: { route: 'Drone' },
    });
  return (
    <Screen
      title="Drone Spraying"
      footer={
        <SubmitButton
          label="Book drone"
          total={pay.total}
          missing={size <= 0 && 'Enter farm area'}
          onPress={confirm}
        />
      }
    >
      <Hero
        photo={require('../assets/photos/drone.jpg')}
        title="Spraying by drone"
        text="Even spray, less water, no walking in the crop"
        tags={['Trained operator', 'Price per acre']}
      />
      <SectionTitle icon="list" tone="green" title="What do you need?" />
      <OptionList options={sprays} value={spray} onChange={setSpray} />
      <SectionTitle icon="sprout" tone="green" title="Crop" />
      <Chips
        options={['Wheat', 'Soybean', 'Paddy', 'Cotton', 'Vegetables']}
        value={crop}
        onChange={setCrop}
      />
      <SectionTitle icon="ruler" tone="yellow" title="Farm area" />
      <Segmented options={['Acre', 'Hectare']} value={unit} onChange={setUnit} />
      <Field
        label={`Area in ${unit.toLowerCase()}s`}
        placeholder="For example, 2.5"
        keyboardType="decimal-pad"
        value={area}
        onChangeText={setArea}
      />
      <SectionTitle icon="calendar" tone="blue" title="Select date" />
      <Chips options={[ASAP, ...days]} value={day} onChange={setDay} />
      {day !== ASAP && (
        <>
          <SectionTitle icon="clock" tone="yellow" title="Select time" />
          <Chips options={timeSlots} value={slot} onChange={setSlot} />
        </>
      )}
      <AddressSection title="Farm address" />
      {pay.section}
    </Screen>
  );
}

/* ---------- Business ---------- */

export function BusinessScreen() {
  const [need, setNeed] = useState('Garden project');
  const [place, setPlace] = useState('Hotel');
  const [detail, setDetail] = useState('');
  const [visit, setVisit] = useState(true);
  const book = useBook();
  const send = () => {
    if (!detail.trim()) {
      Alert.alert('Your requirement', 'Write at least a short line about your need');
      return;
    }
    book({
      kind: 'b2b',
      title: `${need}, ${place}`,
      when: 'Team will contact you',
      details: [['Requirement', detail.trim()], ['Site visit', visit ? 'Yes' : 'No']],
      bill: [],
    });
  };
  return (
    <Screen
      title="For Business"
      footer={<SubmitButton label="Ask for quotation" onPress={send} />}
    >
      <Hero
        photo={require('../assets/photos/s11.jpg')}
        title="Projects and bulk orders"
        text="For hotels, societies and offices"
        tags={['Site visit', 'Custom quotation']}
      />
      <SectionTitle icon="list" tone="green" title="What do you need?" />
      <Chips
        wrap
        options={['Garden project', 'Bulk plants', 'Bulk supplies', 'Monthly maintenance']}
        value={need}
        onChange={setNeed}
      />
      <SectionTitle icon="building" tone="blue" title="Type of place" />
      <Chips
        wrap
        options={['Hotel', 'Resort', 'Society', 'Office', 'School', 'Other']}
        value={place}
        onChange={setPlace}
      />
      <View style={s.gap}>
        <Field
          label="Your requirement"
          placeholder="Area, quantity, budget or any detail"
          multiline
          value={detail}
          onChangeText={setDetail}
        />
      </View>
      <Card style={s.checks}>
        <CheckRow
          label="I want a site visit"
          text="Our team will see the place before the quotation"
          checked={visit}
          onChange={setVisit}
        />
      </Card>
      <AddressSection title="Site address" />
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  gap: { marginTop: 9 },
  gapBig: { marginTop: 20 },
  checks: { marginTop: 20, paddingVertical: 8 },
  listTop: { height: 10 },
  plan: { marginTop: 12, padding: 14, paddingBottom: 13, borderRadius: 20, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.white, ...shadow },
  planActive: { borderColor: colors.accent },
  planName: { flex: 1, fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 24, color: colors.text },
  planPrice: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 28, color: colors.brand },
  planPriceRow: { marginTop: 7 },
  planVisits: { marginLeft: 10, fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  saveTag: { marginLeft: 10, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, backgroundColor: colors.yellowTile },
  saveText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 17, color: colors.noteText },
  point: { marginTop: 7 },
  pointText: { marginLeft: 10, fontFamily: fonts.regular, fontSize: 13, lineHeight: 21, color: colors.text },
  machine: { marginTop: 10, padding: 11, borderRadius: 20, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', ...shadow },
  machinePhoto: { width: 96, height: 96, marginRight: 10, borderRadius: 14 },
  machineName: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  small: { marginTop: 2, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  machinePrice: { marginTop: 2, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.accent },
  status: { alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, backgroundColor: colors.selected },
  statusOff: { backgroundColor: colors.dangerTile },
  statusText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 17, color: colors.greenIcon },
  statusTextOff: { color: colors.danger },
  big: { width: '100%', height: 220, borderRadius: 20 },
  title: { marginTop: 20, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 30, color: colors.text },
  owner: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  specs: { marginTop: 5, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  deposit: { marginTop: 20, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  counter: { marginTop: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counterText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
});
