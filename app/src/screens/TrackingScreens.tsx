import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog } from '../components/Dialog';
import { BookingSummary, StatusTrack } from '../components/booking';
import BillButton from '../components/BillButton';
import { BillCard, PaymentPicker, usePayMethod } from '../components/forms';
import Icon from '../components/Icon';
import PayButton from '../components/PayButton';
import PrimaryButton from '../components/PrimaryButton';
import { Card, EmptyState, Facts, Field, IconTile, LinkRow, Screen, SectionTitle } from '../components/ui';
import {
  Booking, canCancel, dueOf, Fact, isActive, isDone, KIND_LABEL, QUOTED, STEPS, TOPICS, totalOf, TRAVEL_STEP, VISITS_RUNNING,
} from '../data/bookings';
import type { RootStackParamList } from '../navigation/types';
import { dateLabel, rupees } from '../pricing';
import { useApp } from '../state/AppState';
import { useCatalog } from '../state/Catalog';
import { colors, fonts } from '../theme';
import { useAction } from '../useAction';
import { useFresh } from '../useFresh';

type Props<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;

/* ---------- Confirmation ---------- */

export function DoneScreen({ navigation, route }: Props<'Done'>) {
  const insets = useSafeAreaInsets();
  const { bookingPhotos, settings } = useCatalog();
  const b = useApp().bookings.find(x => x.id === route.params.id);
  if (!b) {
    return <MissingBooking />;
  }
  const canPay = !!settings.payOnline && dueOf(b) > 0;
  const order = b.kind === 'order';
  const title = b.awaitingPayment
    ? 'Almost done'
    : order
    ? 'Order placed'
    : b.kind === 'b2b'
    ? 'Enquiry sent'
    : 'Booking request sent';
  const rows: Fact[] = [
    order ? ['Delivery', b.when.replace('Delivery in', 'In')] : ['When', b.when],
    ['Address', b.address],
  ];
  if (b.vendor) {
    rows.push(['Vendor', b.vendor]);
  }
  if (b.payment) {
    rows.push(['Payment', b.payment]);
  }
  if (totalOf(b)) {
    rows.push(['Total', rupees(totalOf(b))]);
  }
  if (b.paid > 0) {
    rows.push(['Paid', rupees(b.paid)]);
  }
  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={s.doneContent}>
        <View style={[s.doneTop, { paddingTop: insets.top + 30 }]}>
          <Image source={bookingPhotos(b).photo} style={s.fillPhoto} resizeMode="cover" />
          <LinearGradient
            colors={['rgba(8,44,20,0.72)', 'rgba(8,44,20,0.94)']}
            style={StyleSheet.absoluteFill}
          />
          <View style={s.ring}>
            <View style={s.tick}>
              <Icon name="checkBold" size={42} color={colors.accent} />
            </View>
          </View>
          <Text style={s.doneTitle}>{title}</Text>
          <Text style={s.doneNext}>Next: {b.awaitingPayment ? 'your payment' : STEPS[b.kind][1].toLowerCase()}</Text>
        </View>
        <View style={s.doneBody}>
          <View style={s.doneCard}>
            <BookingSummary booking={b} />
          </View>
          <SectionTitle icon="details" tone="blue" title="Details" />
          <Facts rows={rows} />
        </View>
      </ScrollView>
      <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
        <PayButton booking={b} auto={route.params.pay} style={s.payFirst} />
        <PrimaryButton
          variant={canPay ? 'outline' : undefined}
          label={order ? 'Track order' : 'View booking'}
          onPress={() => navigation.replace('Booking', { id: b.id })}
        />
        <PrimaryButton
          variant="outline"
          label="Back to home"
          style={s.gapSmall}
          onPress={() => navigation.popTo('Tabs', { screen: 'Home' })}
        />
      </View>
    </View>
  );
}

function MissingBooking() {
  return (
    <Screen title="Booking">
      <EmptyState
        icon="calendarBlank"
        tone="blue"
        title="Booking not found"
        text="It may belong to another login."
      />
    </Screen>
  );
}

/* ---------- One booking ---------- */

export function BookingScreen({ route }: Props<'Booking'>) {
  const { bookings, cancelBooking } = useApp();
  const { busy, run } = useAction();
  useFresh();
  const [asking, setAsking] = useState(false);
  const b = bookings.find(x => x.id === route.params.id);
  if (!b) {
    return <MissingBooking />;
  }
  const label = KIND_LABEL[b.kind].toLowerCase();
  const rows: Fact[] = [['Booked on', dateLabel(new Date(b.createdAt))]];
  if (b.vendor) {
    rows.push(['Vendor', b.vendor]);
  }
  rows.push(['Address', b.address]);
  if (b.payment) {
    rows.push(['Payment', b.payment]);
  }
  if (b.paid > 0) {
    rows.push(['Paid', rupees(b.paid)]);
  }
  if (b.refunded > 0) {
    rows.push(['Returned to you', rupees(b.refunded)]);
  }
  rows.push(...b.details);
  const quoteOpen = !!b.quote && !b.cancelled && b.step === QUOTED;
  return (
    <Screen title={`${KIND_LABEL[b.kind]} ${b.id}`}>
      <BookingSummary booking={b} />
      {b.cancelled ? (
        <View style={s.cancelled}>
          <Icon name="closeCircle" size={24} color={colors.danger} />
          <View style={s.cancelledBody}>
            <Text style={s.cancelledText}>Cancelled</Text>
            {!!b.cancelReason && <Text style={s.cancelledWhy}>{b.cancelReason}</Text>}
          </View>
        </View>
      ) : (
        <>
          <SectionTitle icon="clockCheck" tone="green" title="Status" />
          <StatusTrack steps={STEPS[b.kind]} at={b.step} />
        </>
      )}
      {isActive(b) && TRAVEL_STEP[b.kind] === b.step && <Travelling vendor={b.vendor} />}
      {quoteOpen && <Quotation key={b.quote!.version} booking={b} />}
      {b.kind === 'amc' && !b.cancelled && b.step >= VISITS_RUNNING && (
        <Visits booking={b} />
      )}
      {isDone(b) && <Review booking={b} />}
      <SectionTitle icon="details" tone="blue" title="Details" />
      <Facts rows={rows} />
      {b.bill.length > 0 && !quoteOpen && (
        <View style={s.gapBig}>
          <BillCard lines={b.bill} />
        </View>
      )}
      <PayButton booking={b} style={s.gap} />
      <Actions booking={b} />
      {canCancel(b) &&
        (asking ? (
          <Card style={s.gapBig}>
            <Text style={s.strong}>Cancel this {label}?</Text>
            <PrimaryButton
              variant="danger"
              label="Yes, cancel"
              style={s.gap}
              busy={busy}
              onPress={() => run(() => cancelBooking(b.id))}
            />
            <PrimaryButton
              variant="outline"
              label="No, keep it"
              style={s.gap}
              onPress={() => setAsking(false)}
            />
          </Card>
        ) : (
          <PrimaryButton
            variant="danger"
            label={`Cancel ${label}`}
            style={s.gapBig}
            onPress={() => setAsking(true)}
          />
        ))}
    </Screen>
  );
}

function Travelling({ vendor }: { vendor?: string }) {
  return (
    <>
      <SectionTitle icon="mapRadius" tone="red" title="On the way" />
      <Card style={s.row}>
        <IconTile icon="mapRadius" tone="green" />
        <View style={s.body}>
          <Text style={s.strong}>{vendor ?? 'Our team'} is on the way to you</Text>
        </View>
      </Card>
    </>
  );
}

type PartProps = { booking: Booking };

function Quotation({ booking: b }: PartProps) {
  const { answerQuote } = useApp();
  const { busy, run } = useAction();
  const [mode, setMode] = useState<'read' | 'change' | 'decline'>('read');
  const [method, setMethod] = usePayMethod();
  const [message, setMessage] = useState('');
  const quote = b.quote!;
  const askedChange = quote.status === 'change';
  return (
    <>
      <SectionTitle
        icon="document"
        tone="purple"
        title={quote.version > 1 ? 'New quotation' : 'Quotation'}
      />
      <BillCard lines={quote.bill} />
      <Text style={[s.small, s.gap]}>Vendor's note: {quote.note}</Text>
      {askedChange && (
        <Card style={s.gap}>
          <Text style={s.strong}>You asked for a change</Text>
          <Text style={s.small}>{quote.message}</Text>
          <Text style={s.small}>The vendor will send a new quotation here.</Text>
        </Card>
      )}
      {mode === 'read' && (
        <>
          {!askedChange && (
            <>
              <PaymentPicker value={method} onChange={setMethod} />
              <PrimaryButton
                label={`Approve quotation, ${rupees(totalOf(b))}`}
                style={s.gapBig}
                busy={busy}
                onPress={() =>
                  run(() => answerQuote(b.id, { answer: 'approve', version: quote.version, payment: method }))
                }
              />
              <PrimaryButton
                variant="outline"
                icon="pencil"
                label="Ask for a change"
                style={s.gap}
                onPress={() => setMode('change')}
              />
            </>
          )}
          <PrimaryButton
            variant="danger"
            label="Say no"
            style={s.gap}
            onPress={() => setMode('decline')}
          />
        </>
      )}
      {mode === 'change' && (
        <Card style={s.gap}>
          <Field
            label="What should change?"
            placeholder="For example, smaller plants or a lower price"
            multiline
            maxLength={500}
            value={message}
            onChangeText={setMessage}
          />
          <PrimaryButton
            label="Send"
            style={s.gap}
            disabled={!message.trim()}
            busy={busy}
            onPress={() =>
              run(async () => {
                await answerQuote(b.id, {
                  answer: 'change', version: quote.version, message: message.trim(),
                });
                setMode('read');
              })
            }
          />
          <PrimaryButton variant="outline" label="Back" style={s.gap} onPress={() => setMode('read')} />
        </Card>
      )}
      {mode === 'decline' && (
        <Card style={s.gap}>
          <Text style={s.strong}>Say no to this quotation?</Text>
          <Text style={s.small}>The enquiry will be closed.</Text>
          <PrimaryButton
            variant="danger"
            label="Yes, close it"
            style={s.gap}
            busy={busy}
            onPress={() => run(() => answerQuote(b.id, { answer: 'decline', version: quote.version }))}
          />
          <PrimaryButton
            variant="outline"
            label="No, keep it"
            style={s.gap}
            onPress={() => setMode('read')}
          />
        </Card>
      )}
    </>
  );
}

function Visits({ booking: b }: PartProps) {
  const visits = b.visits ?? [];
  const total = b.visitsTotal ?? 0;
  const share = total ? Math.min(100, (visits.length / total) * 100) : 0;
  return (
    <>
      <SectionTitle icon="calendarCheck" tone="green" title="Garden visits" />
      <Card>
        <View style={s.between}>
          <Text style={s.strong}>{visits.length} of {total} visits done</Text>
          <Icon name="calendarCheck" size={22} color={colors.greenIcon} />
        </View>
        <View style={s.bar}>
          <View style={[s.barFill, { width: `${share}%` }]} />
        </View>
        {visits.length === 0 && (
          <Text style={[s.small, s.gap]}>The report of every visit will show here.</Text>
        )}
        {[...visits].reverse().map((v, i) => (
          <View key={visits.length - i} style={s.visit}>
            <Text style={s.strong}>
              Visit {visits.length - i}, {dateLabel(new Date(v.at))}
            </Text>
            <Text style={s.small}>{v.text}</Text>
          </View>
        ))}
      </Card>
    </>
  );
}

function Review({ booking: b }: PartProps) {
  const { review } = useApp();
  const { busy, run } = useAction();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState('');
  const shown = b.rating ?? stars;
  return (
    <>
      <SectionTitle icon="starOutline" tone="yellow" title={b.rating ? 'Your rating' : 'Rate this'} />
      <Card>
        <View style={s.stars}>
          {[1, 2, 3, 4, 5].map(n => (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={`${n} stars`}
              disabled={!!b.rating}
              hitSlop={4}
              onPress={() => setStars(n)}
            >
              <Icon name={n <= shown ? 'star' : 'starOutline'} size={36} color={colors.sun} />
            </Pressable>
          ))}
        </View>
        {!b.rating && stars > 0 && (
          <>
            <Field
              label="Your review (optional)"
              placeholder="What was good? What can be better?"
              multiline
              maxLength={500}
              value={text}
              onChangeText={setText}
            />
            <PrimaryButton
              label="Send review"
              style={s.gap}
              busy={busy}
              onPress={() => run(() => review(b.id, stars, text.trim()))}
            />
          </>
        )}
        {!!b.review && <Text style={s.review}>{b.review}</Text>}
      </Card>
    </>
  );
}

function Actions({ booking: b }: { booking: Booking }) {
  const navigation = useNavigation<any>();
  const { setQuantity } = useApp();
  const ask = (topic: string) => navigation.navigate('Request', { topic, bookingId: b.id });
  const again = () => {
    Object.entries(b.items ?? {}).forEach(([id, n]) => setQuantity(id, n));
    navigation.navigate(b.again!.route, b.again!.params);
  };
  const rows: React.ComponentProps<typeof LinkRow>[] = [];
  if (b.kind === 'rental' && isActive(b) && b.step === 2) {
    rows.push({ icon: 'calendarPlus', tone: 'green', title: 'Keep the machine longer', text: 'Ask for more days', onPress: () => ask('extend') });
  }
  if (b.kind === 'order' && isDone(b)) {
    rows.push({ icon: 'package', tone: 'green', title: 'Return or exchange', text: 'Damaged, wrong or not as expected', onPress: () => ask('return') });
  }
  if (!isActive(b) && b.again) {
    const title =
      b.kind === 'amc' ? 'Renew this plan' : b.kind === 'order' ? 'Order again' : 'Book again';
    rows.push({ icon: 'refresh', tone: 'green', title, onPress: again });
  }
  rows.push({ icon: 'messageAlert', tone: 'green', title: TOPICS.problem.title, onPress: () => ask('problem') });
  return (
    <>
      <SectionTitle icon="dots" tone="blue" title="More" />
      {rows.map((r, i) => (
        <Card key={r.title} style={i > 0 && s.gap}>
          <LinkRow large {...r} />
        </Card>
      ))}
      <BillButton booking={b} style={s.gap} />
    </>
  );
}

/* ---------- Message to the team ---------- */

export function RequestScreen({ navigation, route }: Props<'Request'>) {
  const { topic, bookingId } = route.params;
  const { bookings, sendRequest } = useApp();
  const { busy, run } = useAction();
  const [text, setText] = useState('');
  const booking = bookings.find(b => b.id === bookingId);
  const { title, hint, after } = TOPICS[topic];
  const send = () => {
    if (!text.trim()) {
      Dialog.alert(title, 'Write a short message first.');
      return;
    }
    run(async () => {
      await sendRequest(topic, text.trim(), bookingId);
      navigation.replace('Help');
    });
  };
  return (
    <Screen
      title={title}
      footer={<PrimaryButton label="Send" busy={busy} onPress={send} />}
    >
      {booking && <BookingSummary booking={booking} />}
      <View style={booking && s.gap}>
        <Field
          label={hint}
          placeholder="Write here"
          multiline
          maxLength={500}
          value={text}
          onChangeText={setText}
        />
      </View>
      <Text style={[s.after, s.gapBig]}>{after}</Text>
    </Screen>
  );
}

const s = StyleSheet.create({
  payFirst: { marginBottom: 10 },
  root: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  body: { flex: 1, marginLeft: 10 },
  gapSmall: { marginTop: 8 },
  gap: { marginTop: 10 },
  gapBig: { marginTop: 20 },
  strong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  after: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.muted },
  doneContent: { paddingBottom: 20 },
  doneTop: { paddingHorizontal: 20, paddingBottom: 74, alignItems: 'center', overflow: 'hidden', backgroundColor: colors.dark },
  fillPhoto: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, width: undefined, height: undefined },
  ring: { width: 104, height: 104, marginBottom: 14, borderRadius: 52, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  tick: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { textAlign: 'center', fontFamily: fonts.bold, fontSize: 25, lineHeight: 32, color: colors.white },
  doneNext: { marginTop: 6, textAlign: 'center', fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: '#DDEBD8' },
  doneBody: { marginTop: -50, paddingHorizontal: 16 },
  doneCard: { borderRadius: 20, boxShadow: '0px 8px 24px rgba(8, 44, 20, 0.28)' },
  footer: { paddingHorizontal: 16, paddingTop: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: colors.white, boxShadow: '0px -4px 14px rgba(11, 51, 21, 0.08)' },
  cancelled: { marginTop: 20, padding: 14, borderRadius: 12, backgroundColor: colors.dangerTile, flexDirection: 'row', alignItems: 'center' },
  cancelledBody: { flex: 1, marginLeft: 10 },
  cancelledWhy: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: colors.text },
  cancelledText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.danger },
  bar: { height: 8, marginTop: 12, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.line },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  visit: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  review: { marginTop: 12, textAlign: 'center', fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
});
