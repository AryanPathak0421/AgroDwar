import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Product } from '../data/products';
import { percentOff, rupees } from '../pricing';
import { useApp } from '../state/AppState';
import { colors, fonts, shadow } from '../theme';
import Icon from './Icon';

/** Photo, or the green icon tile for products that have no photo. */
export function ProductPhoto({ product, iconSize = 56 }: { product: Product; iconSize?: number }) {
  if (product.photo) {
    return <Image source={product.photo} style={s.fill} resizeMode="cover" />;
  }
  return (
    <View style={[s.fill, s.iconTile]}>
      <Icon name={product.icon ?? 'package'} size={iconSize} color={colors.accent} />
    </View>
  );
}

type Props = { product: Product; width: number; compact?: boolean };

/** `compact` is the smaller card used in the Home row. */
export default function ProductCard({ product, width, compact }: Props) {
  const navigation = useNavigation<any>();
  const { addToCart, wishlist, toggleWish } = useApp();
  const saved = wishlist.includes(product.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={product.name}
      onPress={() => navigation.push('Product', { id: product.id })}
      style={[s.card, compact && s.cardCompact, { width }]}
    >
      <View style={[s.photo, { height: compact ? 79 : 127 }]}>
        <ProductPhoto product={product} iconSize={compact ? 40 : 60} />
        <View style={s.off}>
          <Text style={[s.offText, compact && s.offCompact]}>
            {percentOff(product.price, product.mrp)}% OFF
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${saved ? 'Remove' : 'Save'} ${product.name} ${saved ? 'from' : 'to'} wishlist`}
          hitSlop={8}
          onPress={() => toggleWish(product.id)}
          style={[s.heart, compact && s.heartCompact]}
        >
          <Icon
            name={saved ? 'heart' : 'heartOutline'}
            size={compact ? 15 : 18}
            color={saved ? colors.danger : colors.brand}
          />
        </Pressable>
      </View>
      <View style={compact ? s.bodyCompact : s.body}>
        <Text style={[s.name, compact && s.nameCompact]} numberOfLines={1}>
          {product.name}
        </Text>
        <Text style={[s.note, compact && s.noteCompact]} numberOfLines={1}>
          {compact ? `(${product.note})` : product.note}
        </Text>
        <View style={compact ? s.priceRowCompact : s.priceRow}>
          <Text style={[s.price, compact && s.priceCompact]}>
            {rupees(product.price)}
          </Text>
          <Text style={[s.mrp, compact && s.mrpCompact]}>{rupees(product.mrp)}</Text>
          {!product.soldOut && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add ${product.name}`}
              hitSlop={8}
              onPress={() => addToCart(product.id)}
              style={[s.add, compact && s.addCompact]}
            >
              <Icon name="plus" size={compact ? 14 : 20} color={colors.white} />
            </Pressable>
          )}
        </View>
        {product.soldOut && (
          <View style={s.sold}>
            <Text style={s.soldText}>Out of stock</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  iconTile: {
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { padding: 9, borderRadius: 20, backgroundColor: colors.white, ...shadow },
  cardCompact: { padding: 5, borderRadius: 14 },
  photo: { borderRadius: 14, overflow: 'hidden' },
  off: {
    position: 'absolute',
    top: 5,
    left: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 9,
    backgroundColor: colors.accent,
  },
  offText: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 15, color: colors.white },
  offCompact: { fontSize: 7, lineHeight: 10 },
  heart: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartCompact: { width: 20, height: 20, backgroundColor: 'transparent' },
  body: { paddingHorizontal: 4, paddingTop: 7, paddingBottom: 2 },
  bodyCompact: { paddingHorizontal: 4, paddingTop: 3, paddingBottom: 1 },
  name: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 20, color: colors.text },
  nameCompact: { fontSize: 10, lineHeight: 14 },
  note: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 17, color: colors.muted },
  noteCompact: { fontSize: 9, lineHeight: 12 },
  priceRow: { height: 34, marginTop: 8, flexDirection: 'row', alignItems: 'center' },
  priceRowCompact: { height: 19, marginTop: 2, flexDirection: 'row', alignItems: 'center' },
  price: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.text },
  priceCompact: { fontSize: 10.5 },
  mrp: {
    flex: 1,
    marginLeft: 5,
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  mrpCompact: { fontSize: 8.5, marginLeft: 4 },
  add: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCompact: { width: 18.5, height: 18.5 },
  sold: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 7,
    backgroundColor: colors.dangerTile,
  },
  soldText: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 16, color: colors.danger },
});
