import React, { useSyncExternalStore } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, Tone, tones } from '../theme';
import Icon, { IconName } from './Icon';
import PrimaryButton from './PrimaryButton';

export type DialogButton = {
  text: string;
  onPress?: () => unknown;
  style?: 'cancel' | 'destructive';
  /** When every button except Cancel has one, they become large tiles to choose from. */
  icon?: IconName;
};
type Look = { icon?: IconName; tone?: Tone };
type Shown = { id: number; title: string; text?: string; buttons: DialogButton[] } & Required<Look>;

/** The first one is on screen; the others wait for it. */
let queue: Shown[] = [];
let made = 0;
const listeners = new Set<() => void>();
const change = (next: Shown[]) => {
  queue = next;
  listeners.forEach(tell => tell());
};
const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

/** Used like Alert of React Native, but it looks like the rest of the app. */
export const Dialog = {
  alert(title: string, text?: string, buttons?: DialogButton[], look: Look = {}) {
    Keyboard.dismiss();
    const risky = buttons?.some(b => b.style === 'destructive');
    change([
      ...queue,
      {
        id: ++made,
        title,
        text,
        buttons: buttons?.length ? buttons : [{ text: 'OK' }],
        icon: look.icon ?? (risky ? 'help' : 'info'),
        tone: look.tone ?? (risky ? 'red' : 'yellow'),
      },
    ]);
  },
};

/** Draws the dialogs. Once per app, above all pages. */
export function DialogHost() {
  const shown = useSyncExternalStore(subscribe, () => queue[0]);
  if (!shown) {
    return null;
  }
  const { id, title, text, buttons, icon, tone } = shown;
  const close = (button?: DialogButton) => {
    // A second tap while it closes does nothing.
    if (queue[0]?.id === id) {
      change(queue.slice(1));
      button?.onPress?.();
    }
  };
  const cancel = buttons.find(b => b.style === 'cancel');
  const choices = buttons.filter(b => b !== cancel);
  const tiles = choices.length > 1 && choices.every(b => b.icon);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close(cancel)}>
      <View style={s.page}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => close(cancel)} />
        <View accessibilityViewIsModal style={s.card}>
          <View style={[s.badge, { backgroundColor: tones[tone].bg }]}>
            <Icon name={icon} size={30} color={tones[tone].fg} />
          </View>
          <Text accessibilityRole="header" style={s.title}>{title}</Text>
          {!!text && (
            <ScrollView style={s.scroll} contentContainerStyle={s.scrollInner} bounces={false}>
              <Text style={s.text}>{text}</Text>
            </ScrollView>
          )}
          {tiles && (
            <View style={s.row}>
              {choices.map(b => (
                <Pressable
                  key={b.text}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  onPress={() => close(b)}
                  style={({ pressed }) => [s.tile, pressed && s.tileOn]}
                >
                  <Icon name={b.icon!} size={30} color={colors.accent} />
                  <Text style={s.tileText}>{b.text}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={s.row}>
            {(tiles ? buttons.filter(b => b === cancel) : buttons).map(b =>
              b.style === 'destructive' ? (
                <Pressable
                  key={b.text}
                  accessibilityRole="button"
                  accessibilityLabel={b.text}
                  onPress={() => close(b)}
                  style={({ pressed }) => [s.button, s.danger, pressed && s.pressed]}
                >
                  <Text style={s.dangerText}>{b.text}</Text>
                </Pressable>
              ) : (
                <PrimaryButton
                  key={b.text}
                  label={b.text}
                  variant={b.style === 'cancel' ? 'outline' : 'solid'}
                  style={s.button}
                  onPress={() => close(b)}
                />
              ),
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(8, 44, 20, 0.55)' },
  card: { width: '100%', maxWidth: 400, maxHeight: '85%', padding: 22, paddingTop: 26, borderRadius: 26, backgroundColor: colors.white, alignItems: 'center', boxShadow: '0px 12px 36px rgba(11, 51, 21, 0.28)' },
  badge: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 16, fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, textAlign: 'center', color: colors.text },
  scroll: { flexGrow: 0, flexShrink: 1, alignSelf: 'stretch', marginTop: 6 },
  scrollInner: { alignItems: 'center' },
  text: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 22, textAlign: 'center', color: colors.muted },
  row: { flexDirection: 'row', alignSelf: 'stretch', gap: 12, marginTop: 20 },
  button: { flex: 1 },
  tile: { flex: 1, height: 104, borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.selected, alignItems: 'center', justifyContent: 'center' },
  tileOn: { borderColor: colors.accent, backgroundColor: colors.greenTile },
  tileText: { marginTop: 8, fontFamily: fonts.semibold, fontSize: 14.5, color: colors.brand },
  danger: { height: 52, borderRadius: 16, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  dangerText: { fontFamily: fonts.semibold, fontSize: 15.3, color: colors.white },
  pressed: { opacity: 0.85 },
});
