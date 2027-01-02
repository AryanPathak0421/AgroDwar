import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { colors } from '../theme';

const MARK = require('../assets/logo/mark.png');
const FULL = require('../assets/logo/full.png');

/** The sign alone, on a white tile: it is dark green and would vanish on photos and dark green. */
export default function Logo({ width }: { width: number }) {
  return (
    <View style={[s.tile, { width, height: width, borderRadius: width / 4 }]}>
      <Image source={MARK} resizeMode="contain" style={{ width: width * 0.84, height: width * 0.77 }} />
    </View>
  );
}

/** The whole logo with the name, for white pages. */
export function FullLogo({ width }: { width: number }) {
  return (
    <Image
      source={FULL}
      resizeMode="contain"
      accessibilityLabel="Agro Total, complete agriculture solutions"
      style={{ width, height: (width * 454) / 553 }}
    />
  );
}

const s = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
});
