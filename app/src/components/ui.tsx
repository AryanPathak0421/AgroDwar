import React, { ReactNode } from 'react';
import {
  Image,
  ImageSourcePropType,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StatusBar,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppState';
import { colors, fonts, shadow, Tone, tones } from '../theme';
import Icon, { IconName } from './Icon';
import PrimaryButton from './PrimaryButton';

/* ---------- Screen frame ---------- */

type ScreenProps = {
  title: string;
  back?: boolean;
  cart?: boolean;
  search?: { value: string; onChange: (v: string) => void; placeholder: string };
  footer?: ReactNode;
  children: ReactNode;
};

export function CartButton({ size = 42 }: { size?: number }) {
  const navigation = useNavigation<any>();
  const { cartCount } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Cart, ${cartCount} items`}
      onPress={() => navigation.navigate('Cart')}
      style={[s.round, { width: size, height: size }]}
    >
      <Icon name="cart" size={size * 0.57} color={colors.dark} />
      {cartCount > 0 && (
        <View style={s.badge}>
          <Text style={s.badgeText}>{cartCount}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Screen({
  title,
  back = true,
  cart,
  search,
  footer,
  children,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  return (
    // Android 15 and later draws the keyboard over the page.
    <KeyboardAvoidingView style={s.root} behavior="padding">
      <StatusBar barStyle="light-content" />
      <View style={[s.header, { paddingTop: insets.top + 13 }]}>
        <View style={s.headerBg}>
          <Image
            source={require('../assets/photos/banner.jpg')}
            style={s.fillImage}
          />
          <LinearGradient
            colors={['rgba(8,42,18,0.98)', 'rgba(8,42,18,0.85)', 'rgba(8,42,18,0.45)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </View>
        <View style={s.headerRow}>
          {back && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => navigation.goBack()}
              style={s.back}
            >
              <Icon name="arrowLeft" size={22} color={colors.white} />
            </Pressable>
          )}
          <View style={s.flex}>
            <Text style={s.eyebrow}>Agro Total</Text>
            <Text style={s.title} numberOfLines={1}>
              {title}
            </Text>
          </View>
          {cart && <CartButton />}
        </View>
        {search && (
          <View style={s.search}>
            <Icon name="magnify" size={22} color={colors.brand} />
            <TextInput
              accessibilityLabel={search.placeholder}
              value={search.value}
              onChangeText={search.onChange}
              placeholder={search.placeholder}
              placeholderTextColor={colors.placeholder}
              style={s.searchInput}
            />
          </View>
        )}
      </View>
      <View style={s.sheet}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.content}
        >
          {children}
        </ScrollView>
      </View>
      {footer && (
        <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/* ---------- Building blocks ---------- */

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function IconTile({
  icon,
  tone,
  size = 36,
}: {
  icon: IconName;
  tone: Tone;
  size?: number;
}) {
  return (
    <View
      style={[
        s.center,
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: tones[tone].bg,
        },
      ]}
    >
      <Icon name={icon} size={size * 0.57} color={tones[tone].fg} />
    </View>
  );
}

export function SectionTitle({
  icon,
  tone,
  title,
}: {
  icon: IconName;
  tone: Tone;
  title: string;
}) {
  return (
    <View style={s.section}>
      <IconTile icon={icon} tone={tone} size={28} />
      <Text style={s.sectionText}>{title}</Text>
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.chip, active && s.chipActive]}
    >
      <Text style={[s.chipText, active && s.white]}>{label}</Text>
    </Pressable>
  );
}

/** `wrap` flows onto new lines; otherwise the row scrolls to the screen edge. */
export function Chips({
  options,
  value,
  onChange,
  wrap,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  wrap?: boolean;
}) {
  const chips = options.map(o => (
    <Chip key={o} label={o} active={o === value} onPress={() => onChange(o)} />
  ));
  if (wrap) {
    return <View style={s.wrap}>{chips}</View>;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.bleed}
      contentContainerStyle={s.rowContent}
    >
      {chips}
    </ScrollView>
  );
}

export function Segmented({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={s.segmented}>
      {options.map(o => (
        <Pressable
          key={o}
          accessibilityRole="button"
          accessibilityLabel={o}
          accessibilityState={{ selected: o === value }}
          onPress={() => onChange(o)}
          style={s.flex}
        >
          {o === value ? (
            <LinearGradient
              colors={[colors.primary, colors.brand]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={s.segment}
            >
              <Text style={[s.segmentText, s.white]}>{o}</Text>
            </LinearGradient>
          ) : (
            <View style={s.segment}>
              <Text style={s.segmentText}>{o}</Text>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}

export function Field({ label, style, ...input }: { label: string } & TextInputProps) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        style={[s.input, input.multiline && s.multiline, style]}
        {...input}
      />
    </View>
  );
}

export type Option = {
  id: string;
  title: string;
  text: string;
  icon: IconName;
  tone: Tone;
};

export function OptionList({
  options,
  value,
  onChange,
}: {
  options: Option[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <Card style={s.options}>
      {options.map(o => {
        const active = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="radio"
            accessibilityLabel={o.title}
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.id)}
            style={[s.option, active && s.optionActive]}
          >
            <IconTile icon={o.icon} tone={o.tone} />
            <View style={s.optionBody}>
              <Text style={s.optionTitle}>{o.title}</Text>
              <Text style={s.optionText}>{o.text}</Text>
            </View>
            <Icon
              name={active ? 'radioOn' : 'radioOff'}
              size={22}
              color={active ? colors.accent : colors.muted}
            />
          </Pressable>
        );
      })}
    </Card>
  );
}

export function CheckRow({
  label,
  text,
  checked,
  onChange,
}: {
  label: string;
  text?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={s.check}
    >
      <Icon
        name={checked ? 'checkboxOn' : 'checkboxOff'}
        size={24}
        color={checked ? colors.accent : colors.muted}
      />
      <View style={s.checkBody}>
        <Text style={s.optionTitle}>{label}</Text>
        {text && <Text style={s.optionText}>{text}</Text>}
      </View>
    </Pressable>
  );
}

export function Stepper({
  value,
  min,
  onChange,
}: {
  value: number;
  min: number;
  onChange: (v: number) => void;
}) {
  const atMin = value <= min;
  return (
    <View style={s.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Decrease"
        disabled={atMin}
        onPress={() => onChange(value - 1)}
        style={[s.step, atMin && s.stepOff]}
      >
        <Icon name="minus" size={18} color={colors.white} />
      </Pressable>
      <Text style={s.stepValue}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Increase"
        onPress={() => onChange(value + 1)}
        style={s.step}
      >
        <Icon name="plus" size={18} color={colors.white} />
      </Pressable>
    </View>
  );
}

/** Dark photo card at the top of a page. */
export function Hero({
  photo,
  thumb,
  title,
  text,
  tags = [],
  status,
  label,
  onPress,
}: {
  photo: ImageSourcePropType;
  thumb?: ImageSourcePropType;
  title: string;
  text: string;
  tags?: string[];
  /** Highlighted last line, used in the bookings list. */
  status?: string;
  label?: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      accessible={!!onPress}
      disabled={!onPress}
      onPress={onPress}
      style={s.hero}
    >
      <Image source={photo} style={s.heroPhoto} resizeMode="cover" />
      <LinearGradient
        colors={['rgba(9,44,19,0.98)', 'rgba(9,44,19,0.9)', 'rgba(9,44,19,0.45)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      {thumb && <Image source={thumb} style={s.heroThumb} />}
      <View style={s.flex}>
        <Text style={s.heroTitle}>{title}</Text>
        <Text style={s.heroText}>{text}</Text>
        {tags.length > 0 && (
          <View style={s.heroTags}>
            {tags.map(t => (
              <View key={t} style={s.heroTag}>
                <Text style={s.heroTagText}>{t}</Text>
              </View>
            ))}
          </View>
        )}
        {status && <Text style={s.heroStatus}>{status}</Text>}
      </View>
      {onPress && (
        <View style={s.heroGo}>
          <Icon name="chevronRight" size={20} color={colors.brand} />
        </View>
      )}
    </Pressable>
  );
}

/** Label and value rows with a line between them. */
export function Facts({ rows }: { rows: [label: string, value: string][] }) {
  return (
    <Card style={s.facts}>
      {rows.map(([label, value], i) => (
        <View key={label} style={[s.fact, i > 0 && s.factLine]}>
          <Text style={s.factLabel}>{label}</Text>
          <Text style={s.factValue}>{value}</Text>
        </View>
      ))}
    </Card>
  );
}

export function Note({ text }: { text: string }) {
  return (
    <View style={s.note}>
      <Icon name="info" size={18} color={colors.noteText} />
      <Text style={s.noteText}>{text}</Text>
    </View>
  );
}

export function Tag({ label, tone }: { label: string; tone: 'green' | 'gold' | 'red' }) {
  return (
    <View style={[s.tag, { backgroundColor: tagColors[tone].bg }]}>
      <Text style={[s.tagText, { color: tagColors[tone].fg }]}>{label}</Text>
    </View>
  );
}
const tagColors = {
  green: { bg: colors.selected, fg: colors.greenIcon },
  gold: { bg: colors.note, fg: colors.noteText },
  red: { bg: colors.dangerTile, fg: colors.danger },
};

/** For a page whose item is no longer sold. */
export function GonePage({ title }: { title: string }) {
  const navigation = useNavigation();
  return (
    <Screen title={title}>
      <EmptyState
        icon="package"
        tone="green"
        title="Not available any more"
        text="Please go back and choose another one."
        action="Go back"
        onAction={() => navigation.goBack()}
      />
    </Screen>
  );
}

export function EmptyState({
  icon,
  tone,
  title,
  text,
  action,
  onAction,
}: {
  icon: IconName;
  tone: Tone;
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View>
      <Image
        source={require('../assets/photos/welcome.jpg')}
        style={s.emptyPhoto}
      />
      <View style={s.emptyRing}>
        <View style={[s.emptyIcon, { backgroundColor: tones[tone].bg }]}>
          <Icon name={icon} size={40} color={tones[tone].fg} />
        </View>
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyText}>{text}</Text>
      {action && onAction && <PrimaryButton label={action} onPress={onAction} />}
    </View>
  );
}

export function LinkRow({
  icon,
  tone,
  title,
  text,
  large = !!text,
  onPress,
}: {
  icon: IconName;
  tone: Tone;
  title: string;
  text?: string;
  large?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[s.linkRow, !large && s.linkRowPlain]}
    >
      <IconTile icon={icon} tone={tone} size={large ? 42 : 36} />
      <View style={s.optionBody}>
        <Text style={s.optionTitle}>{title}</Text>
        {text && <Text style={s.optionText}>{text}</Text>}
      </View>
      <Icon name="chevronRight" size={22} color={colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  white: { color: colors.white },
  center: { alignItems: 'center', justifyContent: 'center' },
  headerBg: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -24 },
  fillImage: { width: '100%', height: '100%' },
  header: { paddingHorizontal: 16, paddingBottom: 17 },
  headerRow: { height: 44, flexDirection: 'row', alignItems: 'center' },
  back: {
    width: 40,
    height: 40,
    marginRight: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.lime,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.white,
  },
  round: {
    borderRadius: 40,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 10, color: colors.white },
  search: {
    height: 46,
    marginTop: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    paddingVertical: 0,
    fontFamily: fonts.regular,
    fontSize: 14.5,
    color: colors.text,
  },
  sheet: {
    flex: 1,
    overflow: 'hidden',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.bg,
  },
  content: { padding: 16, paddingTop: 18, paddingBottom: 28 },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.white,
    boxShadow: '0px -4px 14px rgba(11, 51, 21, 0.08)',
  },
  card: {
    padding: 15,
    borderRadius: 20,
    backgroundColor: colors.white,
    ...shadow,
  },
  section: {
    marginTop: 20,
    marginBottom: 11,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionText: {
    marginLeft: 8,
    fontFamily: fonts.bold,
    fontSize: 17,
    lineHeight: 26,
    color: colors.dark,
  },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bleed: { marginHorizontal: -16 },
  rowContent: { paddingHorizontal: 16, gap: 8 },
  segmented: {
    padding: 4,
    borderRadius: 16,
    backgroundColor: colors.segment,
    flexDirection: 'row',
  },
  segment: {
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentText: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text },
  field: { marginTop: 11 },
  fieldLabel: {
    marginBottom: 4,
    fontFamily: fonts.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  input: {
    height: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.text,
  },
  multiline: { height: 92, paddingTop: 12, textAlignVertical: 'top' },
  options: { padding: 7 },
  option: {
    padding: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionActive: { borderColor: colors.accent, backgroundColor: colors.selected },
  optionBody: { flex: 1, marginHorizontal: 10 },
  optionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 21,
    color: colors.text,
  },
  optionText: {
    fontFamily: fonts.regular,
    fontSize: 11.9,
    lineHeight: 18,
    color: colors.muted,
  },
  check: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, minHeight: 41 },
  checkBody: { flex: 1, marginLeft: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center' },
  step: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepOff: { opacity: 0.35 },
  stepValue: {
    minWidth: 34,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.text,
  },
  hero: {
    minHeight: 104,
    padding: 14,
    borderRadius: 20,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dark,
  },
  heroPhoto: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    width: undefined,
    height: undefined,
  },
  heroThumb: {
    width: 80,
    height: 80,
    marginRight: 13,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: 16.5,
    lineHeight: 24,
    color: colors.white,
  },
  heroText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.88)',
  },
  heroTags: { marginTop: 7, flexDirection: 'row', gap: 6 },
  heroTag: {
    height: 23,
    paddingHorizontal: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
  },
  heroTagText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.white },
  heroStatus: { marginTop: 6, fontFamily: fonts.semibold, fontSize: 13.2, lineHeight: 21, color: colors.lime },
  heroGo: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  facts: { paddingVertical: 4 },
  fact: { paddingVertical: 11.1, flexDirection: 'row' },
  factLine: { borderTopWidth: 1, borderTopColor: colors.line },
  factLabel: { width: 104, marginRight: 12, fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.muted },
  factValue: { flex: 1, textAlign: 'right', fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20, color: colors.text },
  note: { marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: colors.note, flexDirection: 'row', alignItems: 'center' },
  noteText: { flex: 1, marginLeft: 9, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.noteText },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7 },
  tagText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 17 },
  emptyPhoto: { width: '100%', height: 190, borderRadius: 20 },
  emptyRing: {
    alignSelf: 'center',
    marginTop: -50,
    padding: 11,
    borderRadius: 50,
    backgroundColor: colors.white,
    ...shadow,
  },
  emptyIcon: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    marginTop: 9,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 21,
    lineHeight: 31,
    color: colors.dark,
  },
  emptyText: {
    marginTop: 7,
    marginBottom: 16,
    marginHorizontal: 24,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },
  linkRow: { flexDirection: 'row', alignItems: 'center' },
  linkRowPlain: { paddingVertical: 9.75 },
});
