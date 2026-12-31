import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { colors, fonts } from '../theme';
import Icon, { IconName } from './Icon';

type Props = {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  /** Waiting for the server: shows a spinner and cannot be pressed. */
  busy?: boolean;
  variant?: 'solid' | 'outline' | 'danger';
  style?: StyleProp<ViewStyle>;
};

export default function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  busy,
  variant = 'solid',
  style,
}: Props) {
  const tint =
    variant === 'solid'
      ? colors.white
      : variant === 'danger'
      ? colors.danger
      : colors.brand;
  const content = busy ? (
    <ActivityIndicator color={tint} />
  ) : (
    <>
      {icon && <Icon name={icon} size={20} color={tint} style={styles.icon} />}
      <Text style={[styles.label, { color: tint }, disabled && styles.faded]}>
        {label}
      </Text>
    </>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled || !!busy, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && styles.pressed]}
    >
      {variant === 'solid' ? (
        <LinearGradient
          colors={
            disabled ? ['#629B6B', '#5B866C'] : [colors.primary, colors.brand]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.fill}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.fill, styles.outline, { borderColor: tint }]}>
          {content}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: {
    height: 52,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outline: { borderWidth: 1.5, backgroundColor: colors.white },
  icon: { marginRight: 8 },
  label: { fontFamily: fonts.semibold, fontSize: 15.3 },
  faded: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
