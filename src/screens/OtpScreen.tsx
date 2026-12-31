import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import type { RootStackParamList } from '../navigation/types';
import { useApp } from '../state/AppState';
import { colors, fonts } from '../theme';
import { useAction } from '../useAction';

const LENGTH = 4;
/** The server's OTP_TEST_CODE. Remove this and the note below once real SMS is sent. */
const TEST_OTP = '1234';

type Props = NativeStackScreenProps<RootStackParamList, 'Otp'>;

export default function OtpScreen({ navigation, route }: Props) {
  const { mobile } = route.params;
  const { logIn } = useApp();
  const { busy, run } = useAction();
  const [code, setCode] = useState('');
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState('');

  const change = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, LENGTH));
    setError('');
  };
  const verify = () => {
    if (code.length !== LENGTH) {
      setError('Enter the 4 digit OTP');
      return;
    }
    setError('');
    run(
      async () => {
        if (await logIn(mobile, code)) {
          navigation.replace('About');
        } else {
          navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
        }
      },
      problem => {
        if (problem.status === 401) {
          setCode('');
        }
        setError(problem.message);
      },
    );
  };

  return (
    <AuthLayout heading="Enter OTP">
      <Text style={s.number}>For +91 {mobile}</Text>
      <View style={s.boxes}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <View
            key={i}
            style={[s.box, focused && i === Math.min(code.length, LENGTH - 1) && s.boxActive]}
          >
            <Text style={s.digit}>{code[i] ?? ''}</Text>
          </View>
        ))}
        {/* One see-through input covers the boxes, so paste and SMS autofill work. */}
        {/* Not opacity 0: Android would then hide it from screen readers. */}
        <TextInput
          accessibilityLabel="OTP"
          value={code}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="number-pad"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={LENGTH}
          caretHidden
          style={s.input}
        />
      </View>
      {error !== '' && (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {error}
        </Text>
      )}
      <View style={s.note}>
        <Icon name="info" size={18} color={colors.noteText} />
        <Text style={s.noteText}>
          Test version: no SMS is sent. Use OTP {TEST_OTP}.
        </Text>
      </View>
      <PrimaryButton label="Verify" busy={busy} style={s.verify} onPress={verify} />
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
  number: { marginTop: 11, fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  boxes: { height: 58, marginTop: 14, flexDirection: 'row', gap: 12 },
  box: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxActive: { borderColor: colors.accent },
  digit: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 30, color: colors.text },
  input: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, color: 'transparent' },
  error: { marginTop: 8, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.danger },
  note: {
    minHeight: 39,
    marginTop: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.note,
    flexDirection: 'row',
    alignItems: 'center',
  },
  noteText: { flex: 1, marginLeft: 10, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18, color: colors.noteText },
  verify: { marginTop: 14 },
  change: { marginTop: 14, alignItems: 'center' },
  changeText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.accent },
});
