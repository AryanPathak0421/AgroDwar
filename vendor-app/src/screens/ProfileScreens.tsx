import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Dialog } from '../components/Dialog';
import Icon from '../components/Icon';
import { api, paperSource, Profile } from '../api';
import { askPhoto } from '../components/parts';
import PrimaryButton from '../components/PrimaryButton';
import { Card, CheckRow, Chip, Chips, EmptyState, Facts, Field, LinkRow, Note, Screen, SectionTitle, Stepper, Tag } from '../components/ui';
import { categoryOf, categoryOptions, papersFor } from '../data/catalog';
import { DAYS, digits } from '../data/format';
import type { RootStackParamList } from '../navigation/types';
import { useVendor } from '../state/AppState';
import { missingPapers, profileError, ProfilePart, profileToEdit } from '../state/logic';
import { colors, fonts } from '../theme';

const PARTS: { id: ProfilePart; title: string }[] = [
  { id: 'details', title: 'Your business' },
  { id: 'categories', title: 'What do you offer?' },
  { id: 'area', title: 'Area and timings' },
  { id: 'papers', title: 'Papers' },
  { id: 'bank', title: 'Bank and GST' },
];
const OPENS = ['6 am', '7 am', '8 am', '9 am', '10 am'];
const CLOSES = ['4 pm', '5 pm', '6 pm', '7 pm', '8 pm'];

const toggle = <T,>(list: T[], item: T) =>
  list.includes(item) ? list.filter(x => x !== item) : [...list, item];

/** Papers that were sent from this phone since the app was opened, by their name on the server. */
const sent = new Map<string, string>();

/** One part of the profile, used while registering and again when editing. */
function PartForm({ part, p, set }: { part: ProfilePart; p: Profile; set: (change: Partial<Profile>) => void }) {
  const { token, state, sendPhoto, busy } = useVendor();
  const sendPaper = async (id: string, uri: string) => {
    const name = await sendPhoto(uri, true);
    if (name) {
      sent.set(name, uri);
      set({ papers: { ...p.papers, [id]: name } });
    }
  };
  switch (part) {
    case 'details':
      return (
        <Card>
          <Field label="Your name" placeholder="Full name" value={p.ownerName} onChangeText={ownerName => set({ ownerName })} />
          <Field label="Business name" placeholder="Shop or company name" value={p.name} onChangeText={name => set({ name })} />
        </Card>
      );
    case 'categories':
      return (
        <>
          <Card>
            {categoryOptions.map(o => (
              <CheckRow
                key={o.id}
                label={o.title}
                text={o.text}
                checked={p.kinds.includes(o.id)}
                onChange={() => set({ kinds: toggle(p.kinds, o.id) })}
              />
            ))}
          </Card>
          <Note text="Pick all that fit. One account works for every kind of business." />
        </>
      );
    case 'area':
      return (
        <>
          <Card>
            <Field label="Business address" placeholder="Shop no, street or village" value={p.address} onChangeText={address => set({ address })} />
            <Field label="City or district" placeholder="For example, Indore" value={p.city} onChangeText={city => set({ city })} />
            <Field label="PIN code" placeholder="452001" keyboardType="number-pad" maxLength={6} value={p.pin} onChangeText={v => set({ pin: digits(v) })} />
            <View style={s.radius}>
              <Text style={s.strong}>I work within (km)</Text>
              <Stepper value={p.radius} min={1} onChange={radius => set({ radius })} />
            </View>
          </Card>
          <SectionTitle icon="calendar" tone="blue" title="Working days" />
          <View style={s.wrap}>
            {DAYS.map(d => (
              <Chip key={d} label={d} active={p.days.includes(d)} onPress={() => set({ days: toggle(p.days, d) })} />
            ))}
          </View>
          <SectionTitle icon="clock" tone="yellow" title="Work starts at" />
          <Chips wrap options={OPENS} value={p.opens} onChange={opens => set({ opens })} />
          <SectionTitle icon="clock" tone="yellow" title="Work ends at" />
          <Chips wrap options={CLOSES} value={p.closes} onChange={closes => set({ closes })} />
        </>
      );
    case 'papers':
      return (
        <>
          {papersFor(p.kinds).map(paper => {
            const name = p.papers[paper.id];
            const local = sent.get(name);
            const source = local ? { uri: local } : state.profile.papers[paper.id] === name ? paperSource(token, name) : null;
            return (
              <Pressable
                key={paper.id}
                accessibilityRole="button"
                accessibilityLabel={`${paper.title}, ${name ? 'added' : 'missing'}`}
                disabled={busy}
                onPress={() => askPhoto(uri => sendPaper(paper.id, uri))}
              >
                <Card style={s.paper}>
                  {name && source ? (
                    <Image source={source} style={s.paperPhoto} />
                  ) : (
                    <View style={[s.paperPhoto, s.center]}>
                      <Icon name={name ? 'checkCircle' : 'camera'} size={22} color={colors.accent} />
                    </View>
                  )}
                  <View style={s.paperBody}>
                    <Text style={s.strong}>{paper.title}</Text>
                    <Text style={s.small}>{paper.text}</Text>
                  </View>
                  <Tag label={name ? 'Added' : busy ? 'Wait' : 'Add'} tone={name ? 'green' : 'gold'} />
                </Card>
              </Pressable>
            );
          })}
          <Note text="Only the Agro Total office can see these photos." />
        </>
      );
    case 'bank':
      return (
        <Card>
          <Field label="Account holder name" placeholder="As in the passbook" value={p.holder} onChangeText={holder => set({ holder })} />
          <Field label="Account number" placeholder="9 to 18 digits" keyboardType="number-pad" maxLength={18} value={p.account} onChangeText={v => set({ account: digits(v) })} />
          <Field label="IFSC" placeholder="ABCD0123456" autoCapitalize="characters" maxLength={11} value={p.ifsc} onChangeText={v => set({ ifsc: v.trim().toUpperCase() })} />
          <Text style={s.small}>11 letters and numbers from your passbook or cheque. The fifth is a zero.</Text>
          <Field label="GST number, optional" placeholder="15 letters and numbers" autoCapitalize="characters" maxLength={15} value={p.gst} onChangeText={v => set({ gst: v.trim().toUpperCase() })} />
        </Card>
      );
  }
}

export function RegisterScreen() {
  const { state, draft, setDraft, run, busy } = useVendor();
  const profile = draft ?? profileToEdit(state);
  const [step, setStep] = useState(0);
  const { id, title } = PARTS[step];
  const last = step === PARTS.length - 1;
  const next = async () => {
    const error = profileError(id, profile);
    if (error) {
      Dialog.alert('Please check', error);
    } else if (last) {
      if (await run(api.saveProfile(profile))) {
        setDraft(null);
      }
    } else {
      setStep(step + 1);
    }
  };
  return (
    <Screen
      key={id}
      title={title}
      back={false}
      footer={
        <View style={s.buttons}>
          {step > 0 && <PrimaryButton variant="outline" label="Previous" style={s.flex} onPress={() => setStep(step - 1)} />}
          <PrimaryButton label={last ? 'Send for approval' : 'Next'} style={s.flex} disabled={busy} onPress={next} />
        </View>
      }
    >
      <View accessible accessibilityLabel={`Step ${step + 1} of ${PARTS.length}`} style={s.progress}>
        {PARTS.map((x, i) => <View key={x.id} style={[s.bar, i <= step && s.barOn]} />)}
      </View>
      <PartForm part={id} p={profile} set={change => setDraft({ ...profile, ...change })} />
    </Screen>
  );
}

export function EditProfileScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'EditProfile'>) {
  const { part, kinds } = route.params;
  const { state, run, busy } = useVendor();
  const [draft, setDraft] = useState(() => ({ ...profileToEdit(state), ...(kinds && { kinds }) }));
  const save = async () => {
    const error = profileError(part, draft);
    if (error) {
      Dialog.alert('Please check', error);
      return;
    }
    if (part === 'categories' && missingPapers(draft).length) {
      navigation.replace('EditProfile', { part: 'papers', kinds: draft.kinds });
    } else if (await run(api.saveProfile(draft))) {
      navigation.goBack();
    }
  };
  return (
    <Screen title={PARTS.find(x => x.id === part)!.title} footer={<PrimaryButton label="Save" disabled={busy} onPress={save} />}>
      <PartForm part={part} p={draft} set={change => setDraft(old => ({ ...old, ...change }))} />
    </Screen>
  );
}

export function ReviewScreen() {
  const { state, setDraft, logOut } = useVendor();
  const { profile: p, status, reason } = state;
  return (
    <Screen title="Approval" back={false}>
      {status === 'rejected' ? (
        <EmptyState icon="closeCircle" tone="red" title="Not approved yet" text={`${reason}. Correct it and send it again.`} />
      ) : status === 'suspended' ? (
        <EmptyState icon="closeCircle" tone="red" title="Your account is suspended" text="Please call the Agro Total office." />
      ) : (
        <EmptyState icon="clockCheck" tone="yellow" title="We are checking your details" text="The Agro Total team checks your papers. You can start after that." />
      )}
      <Facts
        rows={[
          ['Business', p.name],
          ['Offers', p.kinds.map(c => categoryOf(c).title).join(', ')],
          ['Area', `${p.city}, ${p.radius} km around`],
          ['Papers', `${papersFor(p.kinds).length} added`],
        ]}
      />
      {status !== 'suspended' && (
        <PrimaryButton variant="outline" label="Change details" style={s.gap} onPress={() => setDraft(profileToEdit(state))} />
      )}
      <PrimaryButton variant="danger" label="Log out" style={s.gap} onPress={logOut} />
    </Screen>
  );
}

export function AccountScreen() {
  const navigation = useNavigation<any>();
  const { state, logOut } = useVendor();
  const { profile: p } = state;
  const missing = missingPapers(p).length;
  const edit = (part: ProfilePart) => () => navigation.navigate('EditProfile', { part });
  const askLogOut = () =>
    Dialog.alert('Log out?', 'Your jobs, listings and wallet stay safe in your account.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: logOut },
    ], { icon: 'logout' });
  return (
    <Screen title="Account" back={false}>
      <Card>
        <Text style={s.name}>{p.name}</Text>
        <Text style={s.small}>{p.ownerName && `${p.ownerName}, `}+91 {state.mobile}</Text>
        <View style={s.tag}><Tag label={state.checking ? 'Changes wait for approval' : 'Approved vendor'} tone={state.checking ? 'gold' : 'green'} /></View>
      </Card>
      <SectionTitle icon="account" tone="green" title="Business profile" />
      <Card>
        <LinkRow icon="building" tone="blue" title="Name and business" onPress={edit('details')} />
        <LinkRow icon="list" tone="green" title="What you offer" text={p.kinds.map(c => categoryOf(c).title).join(', ')} onPress={edit('categories')} />
        <LinkRow icon="mapRadius" tone="red" title="Area and timings" text={`${p.city}, ${p.radius} km. ${p.opens} to ${p.closes}`} onPress={edit('area')} />
        <LinkRow icon="document" tone="yellow" title="Papers" text={missing ? `${missing} missing` : 'All added'} onPress={edit('papers')} />
        <LinkRow icon="bank" tone="purple" title="Bank and GST" text={p.account ? `Account ending ${p.account.slice(-4)}` : 'Not added'} onPress={edit('bank')} />
      </Card>
      <SectionTitle icon="rupee" tone="purple" title="Business" />
      <Card>
        <LinkRow icon="receipt" tone="purple" title="Sales report" onPress={() => navigation.navigate('Report')} />
        <LinkRow icon="bellOutline" tone="blue" title="Notifications" onPress={() => navigation.navigate('Notices')} />
      </Card>
      <PrimaryButton variant="danger" label="Log out" style={s.gap} onPress={askLogOut} />
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  gap: { marginTop: 16 },
  buttons: { flexDirection: 'row', gap: 10 },
  progress: { marginBottom: 16, flexDirection: 'row', gap: 6 },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.segment },
  barOn: { backgroundColor: colors.accent },
  radius: { marginTop: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paper: { marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  paperPhoto: { width: 52, height: 52, borderRadius: 12, backgroundColor: colors.selected },
  paperBody: { flex: 1, marginHorizontal: 12 },
  strong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 19, color: colors.muted },
  name: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27, color: colors.dark },
  tag: { marginTop: 8 },
});
