import React, { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Dialog } from '../components/Dialog';
import { api } from '../api';
import { BillCard, JobCard, PhotoRow, StatusTrack } from '../components/parts';
import PrimaryButton from '../components/PrimaryButton';
import { Card, CheckRow, Chips, EmptyState, Facts, Field, Note, Screen, SectionTitle, Segmented } from '../components/ui';
import { dateLabel, digits, PriceLine, rupees } from '../data/format';
import { ACTIONS, atCode, isActive, isDone, isNew, Job, KIND, REJECT_REASONS, STEPS } from '../data/jobs';
import type { RootStackParamList } from '../navigation/types';
import { useVendor } from '../state/AppState';
import { colors, fonts } from '../theme';

const tabs: Record<string, (j: Job) => boolean> = {
  New: isNew,
  Running: isActive,
  Done: isDone,
  Cancelled: j => j.cancelled,
};

export function JobsScreen() {
  const navigation = useNavigation<any>();
  const wanted = (useRoute().params as { tab?: string } | undefined)?.tab;
  const { state } = useVendor();
  const list = (t: string) => state.jobs.filter(tabs[t]);
  const tab = wanted ?? 'New';
  return (
    <Screen title="Jobs" back={false}>
      <Segmented options={Object.keys(tabs)} value={tab} onChange={t => navigation.setParams({ tab: t })} />
      {list(tab).map(j => (
        <JobCard key={j.id} job={j} onPress={() => navigation.navigate('Job', { id: j.id })} />
      ))}
      {list(tab).length === 0 && (
        <View style={s.gap}>
          <EmptyState icon="calendarBlank" tone="blue" title="Nothing here" text="Bookings, orders and rentals will show here." />
        </View>
      )}
    </Screen>
  );
}

const open = (url: string, problem: string) =>
  Linking.openURL(url).catch(() => Dialog.alert('Not possible on this phone', problem));

/** What the vendor has to fill in to move the job on, when a tap is not enough. */
function StepForm({ job }: { job: Job }) {
  const { run, busy } = useVendor();
  const navigation = useNavigation<any>();
  const [text, setText] = useState('');
  const [damaged, setDamaged] = useState(false);
  const [amount, setAmount] = useState('');
  const cash = job.toCollect > 0 && <Note text={`Take ${rupees(job.toCollect)} in cash from the customer.`} />;

  if (atCode(job)) {
    return (
      <>
        <SectionTitle icon="shield" tone="green" title="Finish the job" />
        <Card>
          {job.kind !== 'order' && (
            <>
              <Text style={s.label}>Photos of the finished work{job.kind === 'drone' ? '' : ', optional'}</Text>
              <PhotoRow photos={job.photos} onChange={list => run(api.setPhotos(job.id, list))} />
            </>
          )}
          {job.needsCode && (
            <Field label="Customer's code" placeholder="4 digits" keyboardType="number-pad" maxLength={4} value={text} onChangeText={v => setText(digits(v))} />
          )}
          <PrimaryButton label={job.kind === 'order' ? 'Mark as delivered' : 'Complete job'} style={s.gap} disabled={busy || (job.needsCode && text.length !== 4)} onPress={() => run(api.step(job.id, job.step, job.needsCode ? { code: text } : undefined))} />
        </Card>
        {job.needsCode && <Note text="The customer finds the code in Updates of the customer app, and tells it to you when happy with the work." />}
        {cash}
      </>
    );
  }
  if (job.kind === 'amc' && job.step === 2) {
    const all = job.visits.length >= (job.visitsTotal ?? 0);
    return all ? (
      <>
        <PrimaryButton label="Finish the plan" style={s.gap} disabled={busy} onPress={() => run(api.step(job.id, 2))} />
        {cash}
      </>
    ) : (
      <>
        <SectionTitle icon="calendarPlus" tone="green" title={`Visit ${job.visits.length + 1} of ${job.visitsTotal}`} />
        <Card>
          <Field label="Visit report" placeholder="What did you do today?" multiline value={text} onChangeText={setText} />
          <PrimaryButton label="Save visit" style={s.gap} disabled={busy || !text.trim()} onPress={async () => (await run(api.visit(job.id, text))) && setText('')} />
        </Card>
      </>
    );
  }
  if (job.kind === 'rental' && job.step === 2) {
    return (
      <>
        <SectionTitle icon="refresh" tone="yellow" title="Machine return" />
        <Card>
          <CheckRow label="The machine is damaged" text={`Taken from the deposit of ${rupees(job.deposit)}`} checked={damaged} onChange={setDamaged} />
          {damaged && (
            <>
              <Field label="Damage charge (₹)" keyboardType="number-pad" maxLength={6} value={amount} onChangeText={v => setAmount(digits(v))} />
              <Field label="What is damaged?" multiline value={text} onChangeText={setText} />
              <View style={s.gap}><PhotoRow photos={job.photos} onChange={list => run(api.setPhotos(job.id, list))} /></View>
            </>
          )}
          <PrimaryButton
            label="Machine is back"
            style={s.gap}
            disabled={busy || (damaged && (!Number(amount) || !text.trim()))}
            onPress={() => run(api.step(job.id, 2, damaged ? { damage: { amount: Number(amount), text } } : undefined))}
          />
        </Card>
      </>
    );
  }
  if (job.kind === 'b2b' && (job.step === 1 || job.step === 2)) {
    return (
      <>
        <PrimaryButton
          variant={job.step === 1 ? 'solid' : 'outline'}
          icon="document"
          label={job.step === 1 ? 'Make quotation' : 'Change quotation'}
          style={s.gap}
          onPress={() => navigation.navigate('Quote', { id: job.id })}
        />
        {job.step === 2 && (
          <Note text={job.quote?.status === 'change' ? `The customer asks for a change: ${job.quote.message}` : 'Waiting for the customer to approve.'} />
        )}
      </>
    );
  }
  return cash || null;
}

export function JobScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Job'>) {
  const { state, run, busy } = useVendor();
  const [rejecting, setRejecting] = useState(false);
  const job = state.jobs.find(j => j.id === route.params.id);
  if (!job) {
    return <Screen title="Job"><Text style={s.text}>This job is not here any more.</Text></Screen>;
  }
  const action = !job.cancelled && ACTIONS[job.kind][job.step];
  let footer;
  if (isNew(job)) {
    footer = (
      <View style={s.buttons}>
        <PrimaryButton variant="danger" label="Reject" style={s.flex} onPress={() => setRejecting(!rejecting)} />
        <PrimaryButton label={ACTIONS[job.kind][0]} style={s.wide} disabled={busy} onPress={() => run(api.accept(job.id))} />
      </View>
    );
  } else if (action) {
    footer = <PrimaryButton label={action} disabled={busy} onPress={() => run(api.step(job.id, job.step))} />;
  }
  return (
    <Screen title={`${KIND[job.kind].label} ${job.id}`} footer={footer}>
      <JobCard job={job} />
      {rejecting && isNew(job) && (
        <>
          <SectionTitle icon="closeCircle" tone="red" title="Why not?" />
          <Chips wrap options={REJECT_REASONS} value="" onChange={async r => (await run(api.reject(job.id, r))) && navigation.goBack()} />
        </>
      )}
      {job.cancelled && <Note text="This booking was cancelled." />}
      {!job.cancelled && (
        <View style={s.gap}><StatusTrack steps={STEPS[job.kind]} at={job.step} /></View>
      )}
      <StepForm key={job.step} job={job} />

      <SectionTitle icon="account" tone="blue" title="Customer" />
      <Facts rows={[['Name', job.customer ?? 'Shown after you accept'], [job.customer ? 'Address' : 'Area', job.address]]} />
      {isActive(job) && job.mobile && (
        <View style={[s.buttons, s.gap]}>
          <PrimaryButton variant="outline" icon="phone" label="Call" style={s.flex} onPress={() => open(`tel:${job.mobile}`, 'Could not open the phone app.')} />
          <PrimaryButton
            variant="outline"
            icon="navigation"
            label="Directions"
            style={s.flex}
            onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(job.address)}`, 'Could not open the map.')}
          />
        </View>
      )}

      <SectionTitle icon="details" tone="green" title="Details" />
      <Facts rows={[['When', job.when], ...job.details, ...(job.payment ? [['Payment', job.payment] as [string, string]] : [])]} />

      {job.bill.length > 0 && (
        <>
          <SectionTitle icon="receipt" tone="purple" title={job.earned ? 'Your earning' : 'Bill'} />
          {job.earned ? (
            <BillCard
              totalLabel="You earned"
              lines={earnedLines(job, job.earned)}
            />
          ) : (
            <BillCard lines={job.bill} />
          )}
          {!job.earned && !job.cancelled && <Note text={`${job.share === null ? 'The office takes its commission from this' : `You get ${rupees(job.share)} of this after commission`} when the job is done.${job.couponByOffice ? ' The office pays for the coupon.' : ''}`} />}
          {job.deposit > 0 && !job.earned && !job.cancelled && (
            <Note
              text={
                job.payment !== 'Cash'
                  ? `The office holds the deposit of ${rupees(job.deposit)} and returns it when the machine is back.`
                  : job.step >= 3
                  ? `The machine is back: give ${rupees(job.deposit)} of the deposit back to the customer in cash.`
                  : job.step === 2
                  ? `You hold the deposit of ${rupees(job.deposit)}. Give it back when the machine is back.`
                  : `Take the deposit of ${rupees(job.deposit)} in cash with the machine, and give it back when the machine is back.`
              }
            />
          )}
        </>
      )}
      {job.quote?.note ? <Note text={job.quote.note} /> : null}
      {job.photos.length > 0 && !atCode(job) && !(job.kind === 'rental' && job.step === 2) && (
        <>
          <SectionTitle icon="image" tone="green" title={job.kind === 'rental' ? 'Photos' : 'Work photos'} />
          <PhotoRow photos={job.photos} />
        </>
      )}
      {job.visits.length > 0 && (
        <>
          <SectionTitle icon="calendarCheck" tone="green" title="Visits" />
          <Card>
            {job.visits.map((v, i) => <Text key={i} style={s.text}>{dateLabel(v.at)}: {v.text}</Text>)}
          </Card>
        </>
      )}
    </Screen>
  );
}

export function QuoteScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Quote'>) {
  const { id } = route.params;
  const { state, run, busy } = useVendor();
  const job = state.jobs.find(j => j.id === id);
  const [lines, setLines] = useState<PriceLine[]>(job?.bill.length ? job.bill : [{ label: '', amount: 0 }]);
  const [note, setNote] = useState(job?.quote?.note ?? '');
  const send = async () => {
    if (lines.some(l => !l.label.trim() || !(l.amount > 0))) {
      Dialog.alert('Please check', 'Every line needs a name and an amount.');
    } else if (!note.trim()) {
      Dialog.alert('Please check', 'Write a note for the customer.');
    } else if (await run(api.quote(id, lines, note))) {
      navigation.goBack();
    }
  };
  const change = (i: number, part: Partial<PriceLine>) =>
    setLines(lines.map((l, k) => (k === i ? { ...l, ...part } : l)));
  return (
    <Screen
      title="Quotation"
      footer={<PrimaryButton label="Send quotation" disabled={busy} onPress={send} />}
    >
      {lines.map((l, i) => (
        <Card key={i} style={s.line}>
          <Field label={`Work or item ${i + 1}`} placeholder="For example, Plants and pots" value={l.label} onChangeText={label => change(i, { label })} />
          <Field label={`Amount ${i + 1} (₹)`} keyboardType="number-pad" maxLength={8} value={l.amount ? String(l.amount) : ''} onChangeText={v => change(i, { amount: Number(digits(v)) })} />
          {lines.length > 1 && (
            <PrimaryButton variant="danger" label={`Remove line ${i + 1}`} style={s.gap} onPress={() => setLines(lines.filter((_, k) => k !== i))} />
          )}
        </Card>
      ))}
      <PrimaryButton variant="outline" icon="plus" label="Add line" onPress={() => setLines([...lines, { label: '', amount: 0 }])} />
      <SectionTitle icon="pencil" tone="yellow" title="Note" />
      <Card><Field label="Note for the customer" placeholder="Days needed, guarantee" multiline value={note} onChangeText={setNote} /></Card>
      <SectionTitle icon="receipt" tone="purple" title="Total" />
      <BillCard lines={lines.filter(l => l.amount > 0)} />
    </Screen>
  );
}

/** The bill turned into what the vendor keeps. */
function earnedLines(job: Job, { commission, net }: NonNullable<Job['earned']>) {
  const lines = [
    ...job.bill,
    ...(job.couponByOffice ? [{ label: 'Coupon, paid by the office', amount: job.couponByOffice }] : []),
    ...(job.deposit ? [{ label: 'Deposit given back', amount: -job.deposit }] : []),
    { label: 'Commission', amount: -commission },
  ];
  const back = lines.reduce((sum, l) => sum + l.amount, 0) - net;
  return back ? [...lines, { label: 'Given back to the customer', amount: -back }] : lines;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  wide: { flex: 1.6 },
  gap: { marginTop: 14 },
  line: { marginBottom: 12 },
  buttons: { flexDirection: 'row', gap: 10 },
  label: { marginBottom: 8, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.muted },
  text: { paddingVertical: 4, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.text },
});
