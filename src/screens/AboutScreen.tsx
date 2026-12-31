import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import PrimaryButton from '../components/PrimaryButton';
import { Field, OptionList } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { AccountKind, useApp } from '../state/AppState';
import { colors, fonts } from '../theme';
import { useAction } from '../useAction';
import { kindOptions } from './AccountScreens';

type Props = NativeStackScreenProps<RootStackParamList, 'About'>;

export default function AboutScreen({ navigation }: Props) {
  const { saveProfile } = useApp();
  const { busy, run } = useAction();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<string>('Individual');
  const start = () =>
    run(async () => {
      await saveProfile(name.trim(), kind as AccountKind);
      navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
    });
  return (
    <AuthLayout heading="Tell us about you">
      <Field label="Your name" placeholder="Full name" value={name} onChangeText={setName} />
      <View style={s.options}>
        <OptionList options={kindOptions} value={kind} onChange={setKind} />
      </View>
      <PrimaryButton label="Start" busy={busy} disabled={!name.trim()} onPress={start} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change number"
        onPress={() => navigation.popTo('Login')}
        style={s.change}
      >
        <Text style={s.changeText}>Change number</Text>
      </Pressable>
    </AuthLayout>
  );
}

const s = StyleSheet.create({
  options: { marginVertical: 14 },
  change: { marginTop: 14, alignItems: 'center' },
  changeText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.accent },
});
