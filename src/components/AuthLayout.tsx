import React, { ReactNode } from 'react';
import { Image, KeyboardAvoidingView, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme';
import Logo from './Logo';

/** Garden photo, logo and heading shared by the login and profile pages. */
export default function AuthLayout({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <KeyboardAvoidingView style={s.root} behavior="padding">
      <StatusBar barStyle="light-content" />
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        <Image source={require('../assets/photos/welcome.jpg')} style={s.photo} resizeMode="cover" />
        <View style={s.sheet}>
          <View style={s.brandBlock}>
            <Logo width={100} variant="dark" />
            <Text style={s.shri}>श्री</Text>
            <Text style={s.brand}>
              AGRO <Text style={s.brandAccent}>DWAR</Text>
            </Text>
            <Text style={s.tagline}>FARMING • GROWTH • PROSPERITY</Text>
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
    paddingBottom: 24,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.white,
  },
  brandBlock: { alignItems: 'center' },
  shri: { fontFamily: fonts.shri, fontSize: 22, lineHeight: 36, marginTop: 3, color: colors.shri },
  brand: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 38, color: colors.brand },
  brandAccent: { color: colors.accent },
  tagline: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 17, letterSpacing: 1.6, color: colors.muted },
  heading: { marginTop: 24, marginBottom: 3, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 30, color: colors.text },
});
