import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Booking, KIND_LABEL } from '../data/bookings';
import { useCatalog } from '../state/Catalog';
import { colors, fonts } from '../theme';
import Icon from './Icon';
import { Card, Hero } from './ui';

/** The dark card that stands for one booking everywhere. */
export function BookingSummary({
  booking: b,
  status,
  onPress,
}: {
  booking: Booking;
  status?: string;
  onPress?: () => void;
}) {
  const { bookingPhotos } = useCatalog();
  return (
    <Hero
      {...bookingPhotos(b)}
      title={b.title}
      text={b.when}
      tags={[KIND_LABEL[b.kind], b.id]}
      status={status}
      label={`${b.title} ${b.id}`}
      onPress={onPress}
    />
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

const s = StyleSheet.create({
  track: { paddingHorizontal: 5, paddingTop: 17, paddingBottom: 16, flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center' },
  line: { position: 'absolute', top: 14, height: 3, backgroundColor: colors.border },
  lineLeft: { left: 0, right: '50%', marginRight: 15 },
  lineRight: { right: 0, left: '50%', marginLeft: 15 },
  lineOn: { backgroundColor: colors.accent },
  dot: {
    width: 31,
    height: 31,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#D9E4D2',
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: { borderColor: colors.accent },
  dotDone: { backgroundColor: colors.accent },
  dotCore: { width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent },
  stepText: {
    marginTop: 6,
    paddingHorizontal: 3,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 11,
    lineHeight: 14,
    color: colors.muted,
  },
  stepNow: { fontFamily: fonts.bold, color: colors.text },
});
