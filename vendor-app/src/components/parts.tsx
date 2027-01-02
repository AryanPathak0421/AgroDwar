import React, { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { Dialog } from './Dialog';
import { photoUrl } from '../api';
import type { FormField, Values } from '../data/catalog';
import { digits, PriceLine, rupees, sumOf } from '../data/format';
import { Job, JobKind, KIND, statusText } from '../data/jobs';
import { useApp } from '../state/AppState';
import { colors, fonts, Tone } from '../theme';
import Icon, { IconName } from './Icon';
import { Card, Chips, Field, Hero, IconTile } from './ui';

/* ---------- Photos ---------- */

async function takePhoto(from: 'camera' | 'gallery', onPhoto: (uri: string) => void) {
  const open = from === 'camera' ? launchCamera : launchImageLibrary;
  const result = await open({ mediaType: 'photo', maxWidth: 1600, maxHeight: 1600, quality: 0.8 });
  const uri = result.assets?.[0]?.uri;
  if (uri) {
    onPhoto(uri);
  } else if (result.errorCode) {
    Dialog.alert('Photo not added', 'Could not open the camera or gallery. Please try again.', undefined, { icon: 'camera' });
  }
}
export const askPhoto = (onPhoto: (uri: string) => void) =>
  Dialog.alert('Add a photo', 'Take a new one, or choose one from the phone.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Gallery', icon: 'image', onPress: () => takePhoto('gallery', onPhoto) },
    { text: 'Camera', icon: 'camera', onPress: () => takePhoto('camera', onPhoto) },
  ], { icon: 'camera', tone: 'green' });

/** Photos on the server; a new one is sent at once. */
export function PhotoRow({ photos, max = 5, onChange }: { photos: string[]; max?: number; onChange?: (photos: string[]) => void }) {
  const { sendPhoto, busy } = useApp();
  const add = async (uri: string) => {
    const photo = await sendPhoto(uri);
    if (photo) {
      onChange!([...photos, photo]);
    }
  };
  return (
    <View style={s.photos}>
      {photos.map((uri, i) => (
        <View key={uri}>
          <Image source={{ uri: photoUrl(uri) }} style={s.photo} />
          {onChange && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${i + 1}`}
              hitSlop={10}
              onPress={() => onChange(photos.filter(x => x !== uri))}
              style={s.photoRemove}
            >
              <Icon name="closeCircle" size={22} color={colors.danger} />
            </Pressable>
          )}
        </View>
      ))}
      {onChange && photos.length < max && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add photo"
          disabled={busy}
          onPress={() => askPhoto(add)}
          style={[s.photo, s.photoAdd]}
        >
          <Icon name="camera" size={24} color={colors.accent} />
          <Text style={s.photoText}>{busy ? 'Please wait' : 'Add photo'}</Text>
        </Pressable>
      )}
    </View>
  );
}

/* ---------- Jobs ---------- */

const jobPhotos: Record<JobKind, number> = {
  service: require('../assets/photos/s5.jpg'),
  amc: require('../assets/photos/amcphoto.jpg'),
  b2b: require('../assets/photos/s11.jpg'),
  order: require('../assets/photos/p16.jpg'),
  rental: require('../assets/photos/e1.jpg'),
  drone: require('../assets/photos/drone.jpg'),
};

/** The dark card that stands for one job everywhere. */
export function JobCard({ job, onPress }: { job: Job; onPress?: () => void }) {
  return (
    <View style={s.job}>
      <Hero
        photo={jobPhotos[job.kind]}
        title={job.title}
        text={job.when}
        tags={[KIND[job.kind].label, job.id]}
        status={[statusText(job), job.total > 0 && rupees(job.total)].filter(Boolean).join(', ')}
        label={`${job.title} ${job.id}`}
        onPress={onPress}
      />
    </View>
  );
}

export function StatusTrack({ steps, at }: { steps: string[]; at: number }) {
  const finished = at >= steps.length - 1;
  return (
    <Card style={s.track}>
      {steps.map((label, i) => {
        const done = i < at || finished;
        const current = i === at && !finished;
        return (
          <View
            key={label}
            accessible
            accessibilityLabel={`${label}${done ? ', done' : current ? ', now' : ''}`}
            style={s.step}
          >
            {i > 0 && <View style={[s.line, s.lineLeft, i <= at && s.lineOn]} />}
            {i < steps.length - 1 && <View style={[s.line, s.lineRight, i < at && s.lineOn]} />}
            <View style={[s.dot, (done || current) && s.dotOn, done && s.dotDone]}>
              {done && <Icon name="checkBold" size={15} color={colors.white} />}
              {current && <View style={s.dotCore} />}
            </View>
            <Text style={[s.stepText, i <= at && s.stepNow]}>{label}</Text>
          </View>
        );
      })}
    </Card>
  );
}

export function BillCard({ lines, totalLabel = 'Total' }: { lines: PriceLine[]; totalLabel?: string }) {
  return (
    <Card>
      {lines.map((l, i) => (
        <View key={`${l.label}${i}`} style={s.row}>
          <Text style={s.rowText}>{l.label}</Text>
          <Text style={s.strong}>{rupees(l.amount)}</Text>
        </View>
      ))}
      <View style={s.total}>
        <Text style={s.strong}>{totalLabel}</Text>
        <Text style={s.totalAmount}>{rupees(sumOf(lines))}</Text>
      </View>
    </Card>
  );
}

/* ---------- Forms ---------- */

export function FormFields({ fields, values, onChange }: {
  fields: FormField[];
  values: Values;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <>
      {fields.map(f =>
        f.options ? (
          <View key={f.key} style={s.options}>
            {fields.length > 1 && <Text style={s.label}>{f.label}</Text>}
            <Chips wrap options={f.options} value={values[f.key]} onChange={v => onChange(f.key, v)} />
          </View>
        ) : (
          <Field
            key={f.key}
            label={f.optional ? `${f.label}, optional` : f.label}
            placeholder={f.hint}
            multiline={f.multiline}
            keyboardType={f.number ? 'number-pad' : 'default'}
            maxLength={f.number ? 7 : 300}
            value={values[f.key] ?? ''}
            onChangeText={v => onChange(f.key, f.number ? digits(v) : v)}
          />
        ),
      )}
    </>
  );
}

/* ---------- Small pieces ---------- */

export function Stat({ icon, tone, value, label, onPress }: {
  icon: IconName;
  tone: Tone;
  value: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress} style={s.stat}>
      <Card style={s.statCard}>
        <IconTile icon={icon} tone={tone} size={34} />
        <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={s.statLabel}>{label}</Text>
      </Card>
    </Pressable>
  );
}

export function Line({ title, text, end }: { title: string; text: string; end?: ReactNode }) {
  return (
    <View style={s.lineRow}>
      <View style={s.flex}>
        <Text style={s.strong}>{title}</Text>
        <Text style={s.small}>{text}</Text>
      </View>
      {end}
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photo: { width: 92, height: 92, borderRadius: 14, backgroundColor: colors.segment },
  photoAdd: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.accent, backgroundColor: colors.selected, alignItems: 'center', justifyContent: 'center' },
  photoText: { marginTop: 3, fontFamily: fonts.semibold, fontSize: 12, color: colors.accent },
  photoRemove: { position: 'absolute', top: -6, right: -6, borderRadius: 11, backgroundColor: colors.white },
  job: { marginTop: 12 },
  track: { paddingHorizontal: 5, paddingTop: 17, paddingBottom: 16, flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center' },
  line: { position: 'absolute', top: 14, height: 3, backgroundColor: colors.border },
  lineLeft: { left: 0, right: '50%', marginRight: 15 },
  lineRight: { right: 0, left: '50%', marginLeft: 15 },
  lineOn: { backgroundColor: colors.accent },
  dot: { width: 31, height: 31, borderRadius: 16, borderWidth: 3, borderColor: '#D9E4D2', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderColor: colors.accent },
  dotDone: { backgroundColor: colors.accent },
  dotCore: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent },
  stepText: { marginTop: 6, paddingHorizontal: 3, textAlign: 'center', fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.muted },
  stepNow: { fontFamily: fonts.bold, color: colors.text },
  row: { paddingBottom: 10, flexDirection: 'row' },
  rowText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  total: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, backgroundColor: colors.selected, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalAmount: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 28, color: colors.brand },
  strong: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  options: { marginTop: 11 },
  label: { marginBottom: 6, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.muted },
  stat: { flexBasis: '47%', flexGrow: 1 },
  statCard: { padding: 13 },
  statValue: { marginTop: 8, fontFamily: fonts.bold, fontSize: 21, lineHeight: 28, color: colors.dark },
  statLabel: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: colors.muted },
  lineRow: { paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
