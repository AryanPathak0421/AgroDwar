import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Dialog } from '../components/Dialog';
import { api } from '../api';
import AuthLayout from '../components/AuthLayout';
import Icon, { IconName } from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import { Field } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { colors, fonts, Tone, tones } from '../theme';
import { useAction } from '../useAction';

const tiles: { icon: IconName; label: string; tone: Tone }[] = [
  { icon: 'tulip', label: 'Garden care', tone: 'green' },
  { icon: 'storefront', label: 'Plant shop', tone: 'red' },
  { icon: 'tractor', label: 'Farm machines', tone: 'yellow' },
];

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
  const { busy, run } = useAction();
  const [value, setValue] = useState('');

  const sendOtp = () => {
    if (value.length !== 10) {
      Dialog.alert('Check the number', 'Enter a 10 digit mobile number.');
      return;
    }
    run(async () => {
      await api.sendOtp(value);
      navigation.navigate('Otp', { mobile: value });
    });
  };

  return (
    <AuthLayout heading="Login with mobile number">
      <Field
        label="Mobile number"
        placeholder="10 digit number"
        keyboardType="number-pad"
        maxLength={10}
        value={value}
        onChangeText={v => setValue(v.replace(/\D/g, ''))}
      />
      <PrimaryButton label="Send OTP" busy={busy} style={s.button} onPress={sendOtp} />
      <View style={s.tiles}>
        {tiles.map(tile => (
          <View key={tile.label} style={[s.tile, { backgroundColor: tones[tile.tone].bg }]}>
            <Icon name={tile.icon} size={26} color={tones[tile.tone].fg} />
            <Text style={s.tileLabel}>{tile.label}</Text>
          </View>
        ))}
      </View>
    </AuthLayout>
  );
}

const s = StyleSheet.create({
  button: { marginTop: 14 },
  tiles: { marginTop: 24, flexDirection: 'row', gap: 10 },
  tile: { flex: 1, height: 79, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { marginTop: 6, fontFamily: fonts.semibold, fontSize: 12, lineHeight: 18, color: colors.text },
});
