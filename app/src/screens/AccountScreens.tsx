import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { BookingSummary } from '../components/booking';
import { AddressForm, addressLine } from '../components/forms';
import Icon, { IconName } from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import {
  Card,
  EmptyState,
  Field,
  Hero,
  IconTile,
  LinkRow,
  OptionList,
  Screen,
  SectionTitle,
  Segmented,
  Tag,
} from '../components/ui';
import type { Option } from '../components/ui';
import {
  Booking,
  isActive,
  isDone,
  requestLine,
  statusText,
  TOPICS,
  totalOf,
} from '../data/bookings';
import { credits } from '../data/credits';
import { dateLabel, rupees } from '../pricing';
import { AccountKind, useApp } from '../state/AppState';
import { useCatalog } from '../state/Catalog';
import { colors, fonts, shadow, Tone, tones } from '../theme';
import { useAction } from '../useAction';
import { useFresh } from '../useFresh';
import { showBill } from './TrackingScreens';

const useNav = () => useNavigation<any>();
const phone = (mobile: string) => `+91 ${mobile || '00000 00000'}`;

export const kindOptions: Option[] = [
  {
    id: 'Individual',
    title: 'Individual',
    text: 'For home, garden or farm',
    icon: 'account',
    tone: 'green',
  },
  {
    id: 'Business',
    title: 'Business',
    text: 'Hotel, society, office or shop',
    icon: 'building',
    tone: 'blue',
  },
];

const filters: Record<string, (b: Booking) => boolean> = {
  Active: isActive,
  Completed: isDone,
  Cancelled: b => !!b.cancelled,
};

export function BookingsScreen() {
  const navigation = useNav();
  const { bookings } = useApp();
  const [tab, setTab] = useState('Active');
  useFresh();
  const list = bookings.filter(filters[tab]);
  return (
    <Screen title="My Bookings" back={false}>
      <Segmented options={Object.keys(filters)} value={tab} onChange={setTab} />
      {list.map((b, i) => (
        <View key={b.id} style={i ? s.nextBooking : s.gap}>
          <BookingSummary
            booking={b}
            status={[statusText(b), totalOf(b) > 0 && rupees(totalOf(b))]
              .filter(Boolean)
              .join(', ')}
            onPress={() => navigation.navigate('Booking', { id: b.id })}
          />
        </View>
      ))}
      {list.length === 0 && (
        <>
          <View style={s.gap} />
          <EmptyState
            icon="calendarBlank"
            tone="blue"
            title={`No ${tab.toLowerCase()} bookings`}
            text="Your services, orders and rentals will show here."
            action="Book a service"
            onAction={() => navigation.navigate('Services')}
          />
          <Card style={s.firstLink}>
            <LinkRow
              icon="storefront"
              tone="yellow"
              title="Shop plants and tools"
              text="Delivery in 2 to 4 days"
              onPress={() => navigation.navigate('Tabs', { screen: 'Shop' })}
            />
          </Card>
          <Card style={s.linkCard}>
            <LinkRow
              icon="tractor"
              tone="red"
              title="Rent a farm machine"
              text="With driver, by the hour or day"
              onPress={() => navigation.navigate('Rental')}
            />
          </Card>
        </>
      )}
    </Screen>
  );
}

const menu: {
  icon: IconName;
  tone: Tone;
  title: string;
  route: string;
  params?: object;
}[][] = [
  [
    {
      icon: 'calendarCheck',
      tone: 'blue',
      title: 'My bookings',
      route: 'Tabs',
      params: { screen: 'Bookings' },
    },
    {
      icon: 'receipt',
      tone: 'purple',
      title: 'Payments and bills',
      route: 'Payments',
    },
    { icon: 'bellOutline', tone: 'yellow', title: 'Updates', route: 'Updates' },
    { icon: 'heartOutline', tone: 'red', title: 'Wishlist', route: 'Wishlist' },
    {
      icon: 'pinOutline',
      tone: 'green',
      title: 'Addresses',
      route: 'Addresses',
    },
  ],
  [
    {
      icon: 'lifebuoy',
      tone: 'blue',
      title: 'Help and support',
      route: 'Help',
    },
    { icon: 'image', tone: 'green', title: 'Photo credits', route: 'Credits' },
  ],
];

export function AccountScreen() {
  const navigation = useNav();
  const { name, kind, mobile, wishlist, addresses, bookings, logOut } =
    useApp();
  const stats: {
    n: number;
    label: string;
    tone: Tone;
    route: string;
    params?: object;
  }[] = [
    {
      n: bookings.length,
      label: 'Bookings',
      tone: 'blue',
      route: 'Tabs',
      params: { screen: 'Bookings' },
    },
    { n: wishlist.length, label: 'Saved', tone: 'red', route: 'Wishlist' },
    {
      n: addresses.length,
      label: 'Addresses',
      tone: 'yellow',
      route: 'Addresses',
    },
  ];
  const askLogOut = () =>
    Alert.alert(
      'Log out?',
      'Your cart and wishlist on this phone will be cleared. Your bookings are kept.',
      [
        { text: 'Stay' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: () => {
            logOut();
            navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
          },
        },
      ],
    );
  return (
    <Screen title="Account" back={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Edit profile"
        onPress={() => navigation.navigate('EditProfile')}
        style={s.profile}
      >
        <Image
          source={require('../assets/photos/s7.jpg')}
          style={s.profilePhoto}
        />
        <LinearGradient
          colors={[
            'rgba(9,44,19,0.98)',
            'rgba(9,44,19,0.85)',
            'rgba(9,44,19,0.4)',
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={s.avatar}>
          <Text style={s.initial}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={s.flex}>
          <Text style={s.name}>{name}</Text>
          <Text style={s.phone}>{phone(mobile)}</Text>
          <View style={s.kind}>
            <Text style={s.kindText}>
              {kind === 'Individual' ? 'Home and farm' : 'Business'}
            </Text>
          </View>
        </View>
        <View style={s.go}>
          <Icon name="chevronRight" size={20} color={colors.brand} />
        </View>
      </Pressable>

      <View style={s.stats}>
        {stats.map(x => (
          <Pressable
            key={x.label}
            accessibilityRole="button"
            accessibilityLabel={`${x.n} ${x.label}`}
            onPress={() => navigation.navigate(x.route, x.params)}
            style={[s.stat, { backgroundColor: tones[x.tone].bg }]}
          >
            <Text style={[s.statNumber, { color: tones[x.tone].fg }]}>
              {x.n}
            </Text>
            <Text style={s.statText}>{x.label}</Text>
          </Pressable>
        ))}
      </View>

      {menu.map((group, g) => (
        <Card key={g} style={s.menu}>
          {group.map((m, i) => (
            <View key={m.title} style={i > 0 && s.menuLine}>
              <LinkRow
                icon={m.icon}
                tone={m.tone}
                title={m.title}
                onPress={() => navigation.navigate(m.route, m.params)}
              />
            </View>
          ))}
        </Card>
      ))}
      <PrimaryButton
        variant="danger"
        label="Log out"
        style={s.gap}
        onPress={askLogOut}
      />
      <Text style={s.version}>Agro Total, version 0.4.2</Text>
    </Screen>
  );
}

export function EditProfileScreen() {
  const navigation = useNav();
  const app = useApp();
  const [name, setName] = useState(app.name);
  const [kind, setKind] = useState<string>(app.kind);
  const { busy, run } = useAction();
  const save = () =>
    run(async () => {
      await app.saveProfile(name.trim(), kind as AccountKind);
      navigation.goBack();
    });
  return (
    <Screen
      title="Edit profile"
      footer={
        <PrimaryButton label="Save" busy={busy} disabled={!name.trim()} onPress={save} />
      }
    >
      <Hero
        photo={require('../assets/photos/s7.jpg')}
        title={app.name}
        text={phone(app.mobile)}
        tags={[app.kind]}
      />
      <View style={s.nameField}>
        <Field
          label="Your name"
          placeholder="Full name"
          value={name}
          onChangeText={setName}
        />
      </View>
      <View style={s.gap}>
        <OptionList options={kindOptions} value={kind} onChange={setKind} />
      </View>
      <Text style={s.hint}>
        Mobile number: {phone(app.mobile)}. To change it, log in with the new
        number.
      </Text>
    </Screen>
  );
}

const paidTag = (b: Booking) =>
  b.cancelled
    ? ({ label: b.refunded > 0 && b.refunded >= b.paid ? 'Returned' : 'Cancelled', tone: 'red' } as const)
    : b.paid >= totalOf(b)
    ? ({ label: 'Paid', tone: 'green' } as const)
    : ({ label: 'Not paid yet', tone: 'gold' } as const);

export function PaymentsScreen() {
  const navigation = useNav();
  const { bookingPhotos } = useCatalog();
  const bills = useApp().bookings.filter(b => totalOf(b) > 0);
  if (!bills.length) {
    return (
      <Screen title="Payments and bills">
        <EmptyState
          icon="receipt"
          tone="purple"
          title="No bills yet"
          text="The bill of every booking and order will be kept here."
          action="Go to shop"
          onAction={() => navigation.navigate('Tabs', { screen: 'Shop' })}
        />
      </Screen>
    );
  }
  const total = bills
    .filter(b => !b.cancelled)
    .reduce((t, b) => t + totalOf(b), 0);
  return (
    <Screen title="Payments and bills">
      <Hero
        photo={require('../assets/photos/s5.jpg')}
        title={rupees(total)}
        text="Total of all your bookings"
        tags={[`${bills.length} ${bills.length === 1 ? 'bill' : 'bills'}`]}
      />
      {bills.map(b => (
        <Card key={b.id} style={s.bill}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${b.title}`}
            onPress={() => navigation.navigate('Booking', { id: b.id })}
            style={s.billRow}
          >
            <Image source={bookingPhotos(b).photo} style={s.billPhoto} />
            <View style={s.billBody}>
              <Text style={s.strong}>{b.title}</Text>
              <Text style={s.by}>
                {[dateLabel(new Date(b.createdAt)), b.payment]
                  .filter(Boolean)
                  .join(', ')}
              </Text>
            </View>
            <View style={s.billEnd}>
              <Text style={s.billTotal}>{rupees(totalOf(b))}</Text>
              <Tag {...paidTag(b)} />
            </View>
          </Pressable>
          {!b.cancelled && (
            <PrimaryButton
              variant="outline"
              icon="pdf"
              label="Bill (PDF)"
              onPress={showBill}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}

export function UpdatesScreen() {
  const navigation = useNav();
  const { bookings, markSeen } = useApp();
  const { notices } = useCatalog();
  useFresh();
  const updates = [
    ...bookings.flatMap(b =>
      b.history.map((h, i) => ({
        key: `${b.id} ${i}`, at: h.at, title: b.title, text: h.text, id: b.id as string | null,
      })),
    ),
    ...notices.map(n => ({ key: n.id, at: n.createdAt, title: n.name, text: n.text, id: null })),
  ]
    .sort((x, y) => y.at - x.at);
  const count = updates.length;
  useEffect(() => markSeen(count), [count, markSeen]);
  return (
    <Screen title="Updates">
      {count === 0 && (
        <EmptyState
          icon="bellOutline"
          tone="yellow"
          title="No updates yet"
          text="News about your bookings and orders will show here."
        />
      )}
      {updates.map(u => (
        <Pressable
          key={u.key}
          accessibilityRole={u.id ? 'button' : 'text'}
          accessibilityLabel={`${u.title}, ${u.text}`}
          disabled={!u.id}
          onPress={() => navigation.navigate('Booking', { id: u.id })}
        >
          <Card style={s.update}>
            <IconTile icon="bellOutline" tone="yellow" size={42} />
            <View style={s.updateBody}>
              <Text style={s.strong}>{u.title}</Text>
              <Text style={s.by}>{u.text}</Text>
              <Text style={s.by}>
                {[u.id, dateLabel(new Date(u.at))].filter(Boolean).join(', ')}
              </Text>
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

export function AddressesScreen() {
  const navigation = useNav();
  const found = useRoute<any>().params?.found;
  const { addresses, address, selectAddress, removeAddress } = useApp();
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();
  return (
    <Screen title="Addresses">
      {found && (
        <View style={s.newAddress}>
          <AddressForm key={`${found.lat},${found.lng}`} found={found} onSaved={() => navigation.goBack()} />
        </View>
      )}
      {addresses.map(a => {
        const on = a.id === address?.id;
        return (
          <Pressable
            key={a.id}
            accessibilityRole="radio"
            accessibilityLabel={`Use ${a.kind}`}
            accessibilityState={{ selected: on }}
            disabled={busy}
            onPress={() => run(() => selectAddress(a.id))}
            style={[s.address, on && s.addressOn, busy && s.waiting]}
          >
            <Icon
              name={on ? 'radioOn' : 'radioOff'}
              size={22}
              color={on ? colors.accent : colors.muted}
            />
            <View style={s.addressBody}>
              <Text style={s.strong}>{a.kind}</Text>
              <Text style={s.addressText}>{addressLine(a)}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete ${a.kind}`}
              hitSlop={12}
              disabled={busy}
              onPress={() => run(() => removeAddress(a.id))}
            >
              <Icon name="delete" size={22} color={colors.danger} />
            </Pressable>
          </Pressable>
        );
      })}
      {found ? null : adding || !addresses.length ? (
        <View style={!addresses.length && s.gap}>
          <AddressForm onSaved={() => setAdding(false)} />
        </View>
      ) : (
        <PrimaryButton
          variant="outline"
          icon="plus"
          label="Add new address"
          onPress={() => setAdding(true)}
        />
      )}
    </Screen>
  );
}

export function HelpScreen() {
  const navigation = useNav();
  const { requests } = useApp();
  const { faqs } = useCatalog();
  useFresh();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen title="Help and support">
      <Hero
        photo={require('../assets/photos/s6.jpg')}
        title="How can we help?"
        text="Find an answer below, or write to our team"
      />
      <PrimaryButton
        icon="message"
        label="Ask a question"
        style={s.gap}
        onPress={() => navigation.navigate('Request', { topic: 'question' })}
      />
      {requests.length > 0 && (
        <>
          <SectionTitle icon="message" tone="blue" title="Your requests" />
          {requests.map(r => (
            <Card key={r.id} style={s.request}>
              <View style={s.between}>
                <Text style={s.strong}>{TOPICS[r.topic].title}</Text>
                <Tag
                  label={r.reply ? 'Answered' : 'Waiting for reply'}
                  tone={r.reply ? 'green' : 'gold'}
                />
              </View>
              <Text style={s.by}>{requestLine(r)}</Text>
              <Text style={s.answer}>{r.text}</Text>
              {!!r.reply && (
                <View style={s.reply}>
                  <Text style={s.strong}>Agro Total</Text>
                  <Text style={s.answer}>{r.reply}</Text>
                </View>
              )}
            </Card>
          ))}
        </>
      )}
      <SectionTitle icon="help" tone="yellow" title="Common questions" />
      {faqs.map(({ id, name: q, answer }) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityLabel={q}
          accessibilityState={{ expanded: open === id }}
          onPress={() => setOpen(open === id ? null : id)}
          style={s.question}
        >
          <View style={s.row}>
            <Text style={s.questionText}>{q}</Text>
            <Icon
              name="chevronDown"
              size={22}
              color={colors.muted}
              style={open === id && s.flip}
            />
          </View>
          {open === id && <Text style={s.answer}>{answer}</Text>}
        </Pressable>
      ))}
    </Screen>
  );
}

export function CreditsScreen() {
  return (
    <Screen title="Photo credits">
      <Text style={s.licence}>
        These photos are used under the Creative Commons Attribution 2.0 licence
        (creativecommons.org/licenses/by/2.0). We cropped them and changed their
        colours.
      </Text>
      {credits.map(([title, by]) => (
        <Card key={`${title} ${by}`} style={s.credit}>
          <IconTile icon="image" tone="green" size={42} />
          <View style={s.creditBody}>
            <Text style={s.questionText}>{title}</Text>
            <Text style={s.by}>{by}</Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  gap: { marginTop: 20 },
  newAddress: { marginTop: 20, marginBottom: 20 },
  nextBooking: { marginTop: 12 },
  bill: { marginTop: 20 },
  billRow: { marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  billPhoto: { width: 56, height: 56, borderRadius: 14 },
  billBody: { flex: 1, marginHorizontal: 12 },
  billEnd: { alignItems: 'flex-end', gap: 3 },
  billTotal: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  strong: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  request: { marginBottom: 10 },
  reply: { marginTop: 10, padding: 12, borderRadius: 12, backgroundColor: colors.selected },
  update: { marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  updateBody: { flex: 1, marginLeft: 10 },
  address: {
    marginBottom: 20,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.white,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadow,
  },
  waiting: { opacity: 0.6 },
  addressOn: { borderColor: colors.accent, backgroundColor: colors.selected },
  addressBody: { flex: 1, marginHorizontal: 10 },
  addressText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  firstLink: { marginTop: 28 },
  nameField: { marginTop: 9 },
  linkCard: { marginTop: 20 },
  profile: {
    height: 104,
    padding: 14,
    borderRadius: 20,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dark,
  },
  profilePhoto: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    width: undefined,
    height: 104,
  },
  avatar: {
    width: 70,
    height: 70,
    marginRight: 12,
    borderRadius: 18,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.bold, fontSize: 28, color: colors.brand },
  name: {
    fontFamily: fonts.bold,
    fontSize: 16.5,
    lineHeight: 24,
    color: colors.white,
  },
  phone: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.9)',
  },
  kind: {
    alignSelf: 'flex-start',
    marginTop: 5,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  kindText: {
    fontFamily: fonts.semibold,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.white,
  },
  go: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { marginTop: 20, flexDirection: 'row', gap: 10 },
  stat: {
    flex: 1,
    height: 69,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNumber: {
    fontFamily: fonts.bold,
    fontSize: 20,
    lineHeight: 27,
    color: colors.text,
  },
  statText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.text,
  },
  menu: { marginTop: 20, paddingVertical: 5 },
  menuLine: { borderTopWidth: 1, borderTopColor: colors.line },
  version: {
    marginTop: 20,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
  hint: {
    marginTop: 20,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  question: {
    marginBottom: 10,
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 16,
    backgroundColor: colors.white,
    ...shadow,
  },
  questionText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  flip: { transform: [{ rotate: '180deg' }] },
  answer: {
    marginTop: 7,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.muted,
  },
  licence: {
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  credit: { marginTop: 20, flexDirection: 'row', alignItems: 'center' },
  creditBody: { flex: 1, marginLeft: 10 },
  by: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
  },
});
