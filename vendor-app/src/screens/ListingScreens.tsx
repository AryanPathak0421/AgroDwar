import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Dialog } from '../components/Dialog';
import { api, Item, photoUrl } from '../api';
import { FormFields, PhotoRow } from '../components/parts';
import PrimaryButton from '../components/PrimaryButton';
import { Card, CheckRow, Chips, EmptyState, Facts, Field, IconTile, LinkRow, Note, Screen, SectionTitle, Tag } from '../components/ui';
import {
  categoryOf, choiceOf, commissionText, dataOf, formError, formOf, isOwn, nameOf, NOUN, OwnKind, priceText, valuesOf,
} from '../data/catalog';
import { digits, rupees } from '../data/format';
import type { RootStackParamList } from '../navigation/types';
import { useVendor } from '../state/AppState';
import { colors, fonts } from '../theme';

function statusOf(item: Item): { label: string; tone: 'green' | 'gold' | 'red' } {
  if (item.status !== 'approved') {
    return item.status === 'pending'
      ? { label: item.live ? 'Change waits for approval' : 'Waiting for approval', tone: 'gold' }
      : { label: 'Not approved', tone: 'red' };
  }
  return item.hidden
    ? { label: 'Taken out by the office', tone: 'red' }
    : item.available
    ? { label: 'Live', tone: 'green' }
    : { label: item.stock === 0 ? 'Out of stock' : 'Hidden', tone: 'gold' };
}

export function ListingsScreen() {
  const navigation = useNavigation<any>();
  const { state, run, busy } = useVendor();
  const { kinds } = state.profile;
  const [picked, setPicked] = useState(kinds[0]);
  // The vendor may have stopped offering the picked category since.
  const category = kinds.includes(picked) ? picked : kinds[0];
  const option = categoryOf(category);
  const noun = NOUN[category];
  const list = state.items.filter(x => x.kind === category);
  const add = () => navigation.navigate('ListingForm', { category });
  return (
    <Screen
      title="My listings"
      back={false}
      footer={list.length > 0 && <PrimaryButton icon="plus" label={`Add ${noun}`} onPress={add} />}
    >
      <Chips
        options={kinds.map(c => categoryOf(c).title)}
        value={option.title}
        onChange={title => setPicked(kinds.find(c => categoryOf(c).title === title)!)}
      />
      {list.length === 0 && (
        <View style={s.gap}>
          <EmptyState
            icon={option.icon}
            tone={option.tone}
            title={`No ${noun} yet`}
            text={category === 'order' || category === 'rental' ? 'Add what you offer, with a photo and price.' : 'Choose from the list of the office and set your own rate.'}
            action={`Add ${noun}`}
            onAction={add}
          />
        </View>
      )}
      {list.map(x => {
        const name = nameOf(state, x);
        const status = statusOf(x);
        return (
          <Card key={x.id} style={s.gap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Edit ${name}`}
              onPress={() => navigation.navigate('ListingForm', { category, id: x.id })}
              style={s.row}
            >
              {typeof x.data.photo === 'string' ? (
                <Image source={{ uri: photoUrl(x.data.photo) }} style={s.photo} />
              ) : (
                <IconTile icon={option.icon} tone={option.tone} size={64} />
              )}
              <View style={s.body}>
                <Text style={s.name}>{name}</Text>
                <Text style={s.text}>{priceText(state, x)}</Text>
                {x.stock !== null && <Text style={s.text}>{x.stock} in stock</Text>}
                <Tag label={status.label} tone={status.tone} />
              </View>
              {x.live && (
                <Switch
                  accessibilityLabel={`${name} available`}
                  value={x.available}
                  disabled={busy}
                  onValueChange={v => { run(api.setAvailable(x.id, v)); }}
                  trackColor={{ true: colors.accent, false: colors.dot }}
                  thumbColor={colors.white}
                />
              )}
            </Pressable>
            {x.status === 'rejected' && <Text style={s.reason}>{x.reason}</Text>}
          </Card>
        );
      })}
    </Screen>
  );
}

type Props = NativeStackScreenProps<RootStackParamList, 'ListingForm'>;

export function ListingFormScreen(props: Props) {
  const { category, id, own } = props.route.params;
  const old = useVendor().state.items.find(x => x.id === id);
  if (category === 'drone' || (category === 'service' && !(old ? isOwn(old) : own))) {
    return <RateForm {...props} kind={category} />;
  }
  return <OwnForm {...props} kind={category} />;
}

/** Saving and deleting are the same for every kind. */
function useItem({ route, navigation }: Props) {
  const { category, id } = route.params;
  const { state, run, busy } = useVendor();
  const old = state.items.find(x => x.id === id);
  const save = async (error: string, data: object) => {
    if (error) {
      Dialog.alert('Please check', error);
    } else if (await run(old ? api.changeItem(old.id, data) : api.addItem(category, data))) {
      navigation.goBack();
    }
  };
  const remove = old && (
    <PrimaryButton
      variant="danger"
      icon="delete"
      label={`Delete ${NOUN[category]}`}
      style={s.gap}
      disabled={busy}
      onPress={() =>
        Dialog.alert(`Delete ${nameOf(state, old)}?`, 'Customers will not see it any more.', [
          { text: 'Keep', style: 'cancel' },
          { text: 'Delete', style: 'destructive', onPress: async () => (await run(api.removeItem(old.id))) && navigation.goBack() },
        ], { icon: 'delete' })
      }
    />
  );
  const refused = old?.status === 'rejected' && <Note text={`Not approved: ${old.reason}. Correct it and send it again.`} />;
  return { state, old, busy, save, remove, refused };
}

/** A service or spraying of the office, at the vendor's own rate. */
function RateForm({ kind, ...props }: Props & { kind: 'service' | 'drone' }) {
  const { state, old, busy, save, remove, refused } = useItem(props);
  const [picked, setPicked] = useState(old?.baseId ?? '');
  const [price, setPrice] = useState(old ? String(old.data.price) : '');
  const taken = state.items.filter(x => x.kind === kind).map(x => x.baseId);
  const free = state.choices[kind].filter(c => !taken.includes(c.id));
  const choice = choiceOf(state, { kind, baseId: picked });
  const send = () =>
    save(!picked ? `Choose a ${NOUN[kind]} first.` : !Number(price) ? 'Fill your rate.' : '', { baseId: picked, price: Number(price) });
  return (
    <Screen
      title={`${old ? 'Edit' : 'Add'} ${NOUN[kind]}`}
      footer={<PrimaryButton label={old ? 'Save' : 'Send for approval'} disabled={busy} onPress={send} />}
    >
      {refused}
      {!old && free.length === 0 && (
        <EmptyState icon={categoryOf(kind).icon} tone={categoryOf(kind).tone} title="Nothing more to add" text="You offer everything that is on the list of the office." />
      )}
      {!old && kind === 'service' && (
        <Card>
          <LinkRow
            icon="plus" tone="green" title="Add a new service" text="Something that is not on this list"
            onPress={() => props.navigation.replace('ListingForm', { category: 'service', own: true })}
          />
        </Card>
      )}
      {!old && [...new Set(free.map(c => c.group))].map(group => (
        <View key={group}>
          <SectionTitle icon="list" tone="green" title={group} />
          <Card>
            {free.filter(c => c.group === group).map(c => (
              <CheckRow key={c.id} label={c.name} text={`Office rate ${rupees(c.price)} ${c.unit}`} checked={picked === c.id} onChange={() => setPicked(c.id)} />
            ))}
          </Card>
        </View>
      ))}
      {(old || choice) && (
        <>
          <SectionTitle icon="rupee" tone="purple" title="Your rate" />
          {choice && <Facts rows={[[NOUN[kind] === 'service' ? 'Service' : 'Spraying', choice.name], ['Office rate', `${rupees(choice.price)} ${choice.unit}`]]} />}
          <Card style={s.gap}>
            <Field label={`Your rate (₹)${choice ? `, ${choice.unit}` : ''}`} placeholder={choice && String(choice.price)} keyboardType="number-pad" maxLength={7} value={price} onChangeText={v => setPrice(digits(v))} />
          </Card>
          <Note text={`Customers see it after the office approves your rate. ${commissionText(state, kind, choice?.group)}`} />
        </>
      )}
      {remove}
    </Screen>
  );
}

/** A product or machine of the vendor. */
function OwnForm({ kind, ...props }: Props & { kind: OwnKind }) {
  const { state, old, busy, save, remove, refused } = useItem(props);
  const form = formOf(state, kind, old);
  const [values, setValues] = useState(() => valuesOf(form, old));
  const [photos, setPhotos] = useState(typeof old?.data.photo === 'string' ? [old.data.photo] : []);
  const send = () =>
    save(formError(form, values) || (photos.length ? '' : 'Add a photo.'), { ...dataOf(form, values), photo: photos[0] });
  return (
    <Screen
      title={`${old ? 'Edit' : 'Add'} ${NOUN[kind]}`}
      footer={<PrimaryButton label={old ? 'Save' : 'Send for approval'} disabled={busy} onPress={send} />}
    >
      {refused}
      <SectionTitle icon="image" tone="blue" title="Photo" />
      <PhotoRow photos={photos} max={1} onChange={setPhotos} />
      {form.map(section => (
        <View key={section.title}>
          <SectionTitle icon="pencil" tone="green" title={section.title} />
          <Card>
            <FormFields fields={section.fields} values={values} onChange={(key, value) => setValues(v => ({ ...v, [key]: value }))} />
          </Card>
          {section.note && <Note text={section.note} />}
        </View>
      ))}
      <Note text={`${old && kind === 'order' ? 'A new stock counts at once. Other changes' : 'Customers see it after the office approves it. Later changes'} are checked too. ${commissionText(state, kind, values.group)}`} />
      {remove}
    </Screen>
  );
}

const s = StyleSheet.create({
  gap: { marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center' },
  photo: { width: 64, height: 64, borderRadius: 16 },
  body: { flex: 1, marginHorizontal: 12, gap: 2 },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.dark },
  text: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted },
  reason: { marginTop: 10, fontFamily: fonts.medium, fontSize: 13, lineHeight: 19, color: colors.danger },
});
