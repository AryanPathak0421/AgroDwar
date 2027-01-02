export const colors = {
  bg: '#FBFBF8',
  white: '#FFFFFF',
  dark: '#0B3315',
  brand: '#14532D',
  primary: '#1F7A2B',
  accent: '#24891F',
  text: '#17301C',
  muted: '#5B6B5F',
  placeholder: '#8E9A90',
  border: '#E1E8DB',
  dot: '#C9D8C2',
  greenTile: '#DDF1D6',
  greenIcon: '#1B6B22',
  yellowTile: '#FFF0C2',
  yellowIcon: '#8A5B00',
  redTile: '#FDE3DC',
  redIcon: '#B4452A',
  sun: '#F2B705',
  shri: '#C62828',
  lime: '#CDEB6B',
  segment: '#E3EDDD',
  selected: '#E8F3E2',
  blueTile: '#DCEBFA',
  blueIcon: '#1C5A96',
  purpleTile: '#F1E2F6',
  purpleIcon: '#7A3C8F',
  note: '#FFF6D6',
  noteText: '#7A5A00',
  danger: '#C62828',
  dangerTile: '#FDE4E4',
  line: '#E1E8DB',
};

export const fonts = {
  regular: 'Figtree-Regular',
  medium: 'Figtree-Medium',
  semibold: 'Figtree-SemiBold',
  bold: 'Figtree-Bold',
  extrabold: 'Figtree-ExtraBold',
  shri: 'YatraOne-Regular',
};

export const tones = {
  green: { bg: colors.greenTile, fg: colors.greenIcon },
  yellow: { bg: colors.yellowTile, fg: colors.yellowIcon },
  red: { bg: colors.redTile, fg: colors.redIcon },
  blue: { bg: colors.blueTile, fg: colors.blueIcon },
  purple: { bg: colors.purpleTile, fg: colors.purpleIcon },
};
export type Tone = keyof typeof tones;

export const shadow = { boxShadow: '0px 4px 14px rgba(11, 51, 21, 0.08)' };
