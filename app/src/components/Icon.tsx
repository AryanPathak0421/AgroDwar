import React from 'react';
import { StyleProp, Text, TextStyle } from 'react-native';

// Codepoints from MaterialCommunityIcons.ttf (android/app/src/main/assets/fonts).
const glyphs = {
  account: 983044,
  accountCircle: 983049,
  accountSearch: 983062,
  arrowLeft: 983117,
  arrowRight: 983124,
  bank: 986752,
  bell: 983194,
  bellOutline: 983196,
  building: 985489,
  calendar: 983277,
  calendarBlank: 983278,
  calendarPlus: 983283,
  calendarCheck: 983279,
  calendarRemove: 986181,
  camera: 983296,
  card: 983451,
  cart: 983312,
  cash: 983316,
  check: 983340,
  checkBold: 986654,
  checkCircle: 984544,
  checkDecagram: 984977,
  checkboxOff: 983345,
  checkboxOn: 983346,
  chevronDown: 983360,
  chevronRight: 983362,
  clock: 983376,
  clockCheck: 985493,
  closeCircle: 983386,
  coupon: 988203,
  crosshairs: 983460,
  delete: 985575,
  details: 985581,
  document: 985582,
  dots: 983512,
  fertilizer: 987440,
  filters: 988482,
  hardHat: 984501,
  heart: 983761,
  heartOutline: 983765,
  help: 984613,
  home: 983772,
  image: 985462,
  info: 983805,
  lifebuoy: 985214,
  list: 984918,
  logout: 983875,
  magnify: 983881,
  map: 983885,
  mapRadius: 983890,
  message: 983914,
  messageAlert: 985604,
  minus: 983924,
  pdf: 983590,
  pencil: 984043,
  pin: 983886,
  pinOutline: 985049,
  package: 984022,
  plus: 984085,
  plusBox: 984836,
  radioOff: 984125,
  radioOn: 984126,
  receipt: 989660,
  refresh: 984144,
  ruler: 986306,
  rupee: 983471,
  sack: 986414,
  shield: 984421,
  skipNext: 984237,
  sort: 984250,
  spray: 984677,
  sprout: 986726,
  star: 984270,
  starOutline: 984274,
  storefront: 985031,
  tag: 984313,
  tractor: 985234,
  trash: 985722,
  tree: 984369,
  truck: 984382,
  tulip: 985585,
  tune: 984622,
  upi: 989181,
};

export type IconName = keyof typeof glyphs;
export const isIcon = (name: string | null): name is IconName =>
  name !== null && Object.hasOwn(glyphs, name);

type Props = {
  name: IconName;
  size: number;
  color: string;
  style?: StyleProp<TextStyle>;
};

const FAMILY = { fontFamily: 'MaterialCommunityIcons' };

export default function Icon({ name, size, color, style }: Props) {
  return (
    <Text
      allowFontScaling={false}
      accessible={false}
      style={[FAMILY, { fontSize: size, color }, style]}
    >
      {String.fromCodePoint(glyphs[name])}
    </Text>
  );
}
