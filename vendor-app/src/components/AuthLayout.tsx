import React, { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme';

/** Garden photo, logo and heading shared by the login and profile pages. */
export default function AuthLayout({ heading, children }: { heading: string; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={s.root} behavior="padding">
      <StatusBar barStyle="light-content" />
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        <Image source={require('../assets/photos/welcome.jpg')} style={s.photo} resizeMode="cover" />
        <View style={[s.sheet, { paddingBottom: bottom + 24 }]}>
          <View style={s.brandBlock}>
            <Text style={s.shri}>श्री</Text>
            <Image accessibilityLabel="Agro Total" source={require('../assets/logo.png')} style={s.logo} />
            <Text style={s.tagline}>VENDOR APP</Text>
          </View>
          <Text style={s.heading}>{heading}</Text>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.white },
  scroll: { flexGrow: 1 },
  photo: { width: '100%', height: 244 },
  sheet: {
    flexGrow: 1,
    marginTop: -30,
    paddingHorizontal: 24,
    paddingTop: 28,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.white,
  },
  brandBlock: { alignItems: 'center' },
  shri: { fontFamily: fonts.shri, fontSize: 22, lineHeight: 36, color: colors.shri },
  logo: { width: 220, height: 181 },
  tagline: { marginTop: 8, fontFamily: fonts.medium, fontSize: 11, lineHeight: 17, letterSpacing: 1.6, color: colors.muted },
  heading: { marginTop: 24, marginBottom: 3, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 30, color: colors.text },
});
