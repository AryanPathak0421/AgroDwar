import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AddressSection, SubmitButton, useBook, usePayment } from '../components/forms';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import { Card, Chips, Field, GonePage, Hero, OptionList, Screen, SectionTitle, Segmented } from '../components/ui';
import type { Option } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { nextDays, rupees, timeSlots } from '../pricing';
import { Service, useCatalog } from '../state/Catalog';
import { colors, fonts, shadow } from '../theme';

type Props<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;

export function ServicesScreen({ navigation }: Props<'Services'>) {
  const { services, serviceGroups } = useCatalog();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const width = (useWindowDimensions().width - 43) / 2;
  const list = services.filter(
    x =>
      (group === 'All' || x.group === group) &&
      x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <Screen
      title="Services"
      search={{ value: query, onChange: setQuery, placeholder: 'Search services' }}
    >
      <Segmented
        options={['All', ...serviceGroups]}
        value={group}
        onChange={setGroup}
      />
      <View style={s.grid}>
        {list.map(x => (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityLabel={x.name}
            onPress={() => navigation.navigate('Service', { id: x.id })}
            style={[s.card, { width }]}
          >
            <Image source={x.photo} style={s.photo} />
            <Text style={s.name}>{x.name}</Text>
            <Text style={s.price}>{rupees(x.price)} {x.unit}</Text>
          </Pressable>
        ))}
      </View>
      {list.length === 0 && (
        <Text style={s.none}>No service found. Try another word or category.</Text>
      )}
    </Screen>
  );
}

const steps = [
  'Choose the date, time and address',
  'A vendor near you accepts the work',
  'Follow every step in My Bookings',
];

export function ServiceScreen({ navigation, route }: Props<'Service'>) {
  const { service, services } = useCatalog();
  const item = service(route.params.id);
  if (!item) {
    return <GonePage title="Service" />;
  }
  const others = services.filter(x => x.id !== item.id).slice(0, 3);
  return (
    <Screen
      title={item.name}
      footer={
        <View style={s.row}>
          <View style={s.footerPrice}>
            <Text style={s.footerAmount}>{rupees(item.price)}</Text>
            <Text style={s.footerUnit}>{item.unit}</Text>
          </View>
          <PrimaryButton
            label="Book now"
            style={s.flex}
            onPress={() => navigation.navigate('BookService', { id: item.id })}
          />
        </View>
      }
    >
      <Image source={item.photo} style={s.big} />
      <Text style={s.title}>{item.name}</Text>
      <Text style={s.about}>{item.about}</Text>
      <SectionTitle icon="checkDecagram" tone="green" title="What you get" />
      <Card>
        {item.includes.map((x, i) => (
          <View key={x} style={[s.row, i > 0 && s.gap]}>
            <Icon name="checkCircle" size={20} color={colors.accent} />
            <Text style={s.line}>{x}</Text>
          </View>
        ))}
      </Card>
      <SectionTitle icon="clockCheck" tone="yellow" title="How it works" />
      <Card>
        {steps.map((x, i) => (
          <View key={x} style={[s.row, i > 0 && s.gapBig]}>
            <View style={s.number}>
              <Text style={s.numberText}>{i + 1}</Text>
            </View>
            <Text style={[s.line, s.number12]}>{x}</Text>
          </View>
        ))}
      </Card>
      <View style={s.cancel}>
        <Icon name="calendarRemove" size={22} color={colors.brand} />
        <Text style={s.cancelText}>
          Cancel free of charge until the vendor is on the way.
        </Text>
      </View>
      <SectionTitle icon="tulip" tone="red" title="Other services" />
      {others.map(x => (
        <Pressable
          key={x.id}
          accessibilityRole="button"
          accessibilityLabel={x.name}
          onPress={() => navigation.push('Service', { id: x.id })}
          style={s.other}
        >
          <Image source={x.photo} style={s.otherPhoto} />
          <View style={s.flex}>
            <Text style={s.otherName}>{x.name}</Text>
            <Text style={s.footerUnit}>{rupees(x.price)} {x.unit}</Text>
          </View>
          <Icon name="chevronRight" size={22} color={colors.muted} />
        </Pressable>
      ))}
    </Screen>
  );
}

const anyVendor: Option = {
  id: 'any', title: 'Any available vendor', text: 'The first free vendor will accept',
  icon: 'accountSearch', tone: 'green',
};

export function BookServiceScreen({ route }: Props<'BookService'>) {
  const item = useCatalog().service(route.params.id);
  return item ? <BookServiceForm item={item} /> : <GonePage title="Book service" />;
}

function BookServiceForm({ item }: { item: Service }) {
  const [days] = useState(() => nextDays(7));
  const [when, setWhen] = useState('Schedule');
  const [day, setDay] = useState(days[0]);
  const [slot, setSlot] = useState(timeSlots[0]);
  const [vendor, setVendor] = useState('any');
  const [note, setNote] = useState('');
  const { vendors, couponsFor } = useCatalog();
  const { busy, book } = useBook();
  const pay = usePayment({
    coupons: couponsFor('service'),
    lines: [{ label: `${item.name} (${item.unit})`, amount: item.price }],
  });
  const options: Option[] = [
    anyVendor,
    ...vendors
      .filter(x => x.kinds.includes('service'))
      .map(x => ({ id: x.id, title: x.name, text: x.city, icon: 'hardHat', tone: 'blue' } as const)),
  ];
  const chosen = options.find(o => o.id === vendor) ?? anyVendor;
  const confirm = () =>
    book(
      {
        kind: 'service',
        serviceId: item.id,
        when: when === 'Schedule' ? `${day}, ${slot}` : 'As soon as possible',
        vendorId: chosen.id === 'any' ? undefined : chosen.id,
        note: note.trim(),
      },
      pay.payment,
    );
  return (
    <Screen
      title="Book service"
      footer={<SubmitButton label="Confirm booking" total={pay.total} busy={busy} onPress={confirm} />}
    >
      <Hero
        photo={item.photo}
        thumb={item.photo}
        title={item.name}
        text={`${rupees(item.price)} ${item.unit}`}
      />
      <SectionTitle icon="clock" tone="yellow" title="When do you need it?" />
      <Segmented options={['Schedule', 'Right now']} value={when} onChange={setWhen} />
      {when === 'Schedule' && (
        <>
          <SectionTitle icon="calendar" tone="blue" title="Select date" />
          <Chips options={days} value={day} onChange={setDay} />
          <SectionTitle icon="clock" tone="yellow" title="Select time" />
          <Chips options={timeSlots} value={slot} onChange={setSlot} />
        </>
      )}
      <AddressSection title="Service address" />
      {!item.seller && (
        <>
          <SectionTitle icon="hardHat" tone="blue" title="Choose a vendor" />
          <OptionList options={options} value={chosen.id} onChange={setVendor} />
        </>
      )}
      <View style={s.gap}>
        <Field
          label="Note for vendor (optional)"
          placeholder="Garden size, plants or problem"
          multiline
          value={note}
          onChangeText={setNote}
        />
      </View>
      {pay.section}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  gap: { marginTop: 10 },
  gapBig: { marginTop: 14 },
  grid: { marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  card: { padding: 9, borderRadius: 20, backgroundColor: colors.white, ...shadow },
  photo: { width: '100%', height: 112, borderRadius: 14 },
  name: { flexGrow: 1, marginTop: 8, marginHorizontal: 4, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  price: { marginTop: 2, marginBottom: 4, marginHorizontal: 4, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 18, color: colors.accent },
  none: { marginTop: 12, textAlign: 'center', fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  big: { width: '100%', height: 230, borderRadius: 20 },
  title: { marginTop: 20, fontFamily: fonts.bold, fontSize: 21, lineHeight: 32, color: colors.brand },
  about: { marginTop: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  line: { flex: 1, marginLeft: 10, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
  number: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  number12: { marginLeft: 12 },
  numberText: { fontFamily: fonts.bold, fontSize: 13, color: colors.white },
  cancel: { marginTop: 20, padding: 12, borderRadius: 14, backgroundColor: colors.selected, flexDirection: 'row', alignItems: 'center' },
  cancelText: { flex: 1, marginLeft: 10, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.text },
  other: { marginBottom: 10, padding: 15, borderRadius: 20, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', ...shadow },
  otherPhoto: { width: 48, height: 48, marginRight: 10, borderRadius: 12 },
  otherName: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  footerPrice: { marginRight: 14 },
  footerAmount: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: colors.brand },
  footerUnit: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
});
