import React, { useState } from 'react';
import {
  Image,
  ImageSourcePropType,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Icon, { IconName } from '../components/Icon';
import Logo from '../components/Logo';
import PrimaryButton from '../components/PrimaryButton';
import type { RootStackParamList } from '../navigation/types';
import { colors, fonts } from '../theme';

type Page = {
  photo: ImageSourcePropType;
  icon: IconName;
  tile: string;
  tint: string;
  cardTitle: string;
  cardText: string;
  title: string;
  body: string;
};

const pages: Page[] = [
  {
    photo: require('../assets/photos/s5.jpg'),
    icon: 'tulip',
    tile: colors.greenTile,
    tint: colors.greenIcon,
    cardTitle: 'Garden and lawn care',
    cardText: 'Trained gardeners near you',
    title: 'A greener home,\nwithout the work',
    body: 'Book gardeners, terrace gardens and yearly care plans.',
  },
  {
    photo: require('../assets/photos/e1.jpg'),
    icon: 'tractor',
    tile: colors.yellowTile,
    tint: colors.yellowIcon,
    cardTitle: 'Tractors, tools and drones',
    cardText: 'By the hour, day or acre',
    title: 'Farm machines\nwhen you need them',
    body: 'Rent machines with a driver, or book drone spraying for your crop.',
  },
  {
    photo: require('../assets/photos/p2.jpg'),
    icon: 'storefront',
    tile: colors.redTile,
    tint: colors.redIcon,
    cardTitle: 'Plants, pots and seeds',
    cardText: 'Delivered to your door',
    title: 'Everything your\ngarden needs',
    body: 'Shop plants, tools and supplies, and follow every order.',
  },
];

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

export default function WelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const page = pages[index];
  const last = index === pages.length - 1;
  const finish = () => navigation.replace('Login');

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" />
      <View style={styles.photoWrap}>
        <Image source={page.photo} style={styles.photo} resizeMode="cover" />
        <LinearGradient
          colors={['rgba(11,51,21,0.75)', 'rgba(11,51,21,0)']}
          style={styles.shade}
        />
        <View style={[styles.header, { top: insets.top + 12 }]}>
          <Logo width={46} />
          <Text style={styles.brand}>Agro Total</Text>
          {!last && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skip"
              hitSlop={12}
              onPress={finish}
            >
              <Text style={styles.skip}>Skip</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.card}>
        <View style={[styles.tile, { backgroundColor: page.tile }]}>
          <Icon name={page.icon} size={26} color={page.tint} />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle}>{page.cardTitle}</Text>
          <Text style={styles.cardText}>{page.cardText}</Text>
        </View>
      </View>

      <View style={styles.dots}>
        {pages.map((p, i) => (
          <View
            key={p.cardTitle}
            style={[styles.dot, i === index && styles.dotActive]}
          />
        ))}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.title}>{page.title}</Text>
        <Text style={styles.body}>{page.body}</Text>
        <PrimaryButton
          label={last ? 'Get started' : 'Next'}
          onPress={() => (last ? finish() : setIndex(index + 1))}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  photoWrap: {
    flex: 1,
    overflow: 'hidden',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  photo: { width: '100%', height: '100%' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, height: 200 },
  header: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  brand: {
    flex: 1,
    marginLeft: 11,
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 27,
    color: colors.white,
  },
  skip: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.white,
  },
  card: {
    marginTop: -36,
    marginHorizontal: 20,
    padding: 14.5,
    borderRadius: 18,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    boxShadow: '0px 6px 18px rgba(11, 51, 21, 0.10)',
  },
  tile: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, marginLeft: 10 },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  cardText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  dots: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.dot },
  dotActive: { width: 22, backgroundColor: colors.accent },
  bottom: { marginTop: 15, paddingHorizontal: 20 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 26,
    lineHeight: 34,
    color: colors.dark,
  },
  body: {
    marginTop: 12,
    marginBottom: 18,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
  },
});
