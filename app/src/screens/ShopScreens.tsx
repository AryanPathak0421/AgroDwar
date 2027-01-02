import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AddressSection, PriceDetails, SubmitButton, useBook, usePayment } from '../components/forms';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import ProductCard, { ProductPhoto } from '../components/ProductCard';
import { Card, CheckRow, Chips, EmptyState, GonePage, Hero, Note, Screen, SectionTitle, Stepper } from '../components/ui';
import type { RootStackParamList } from '../navigation/types';
import { deliveryFor, percentOff, rupees } from '../pricing';
import { useApp } from '../state/AppState';
import { Product, useCatalog } from '../state/Catalog';
import { colors, fonts } from '../theme';

type Props<K extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, K>;

function Grid({ items }: { items: Product[] }) {
  const width = (useWindowDimensions().width - 43) / 2;
  return (
    <View style={s.grid}>
      {items.map(p => (
        <ProductCard key={p.id} product={p} width={width} />
      ))}
    </View>
  );
}

const sorts = ['Popular', 'Price: low to high', 'Price: high to low'];
const ranges: Record<string, (n: number) => boolean> = {
  'Any price': () => true,
  'Below ₹200': n => n < 200,
  '₹200 to ₹500': n => n >= 200 && n <= 500,
  'Above ₹500': n => n > 500,
};

export function ShopScreen() {
  const { products, productGroups } = useCatalog();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('All');
  const [open, setOpen] = useState(false);
  const [sort, setSort] = useState(sorts[0]);
  const [range, setRange] = useState('Any price');
  const [inStock, setInStock] = useState(false);
  const [offer, setOffer] = useState(false);
  // Home opens one group; the params are new with every press there.
  const wanted = useRoute<any>().params;
  useEffect(() => {
    if (wanted?.group) {
      setGroup(wanted.group);
      setQuery('');
    }
  }, [wanted]);

  const list = products.filter(
    p =>
      (group === 'All' || p.group === group) &&
      p.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      ranges[range](p.price) &&
      (!inStock || !p.soldOut) &&
      (!offer || p.mrp > p.price),
  );
  if (sort !== sorts[0]) {
    const sign = sort === sorts[1] ? 1 : -1;
    list.sort((a, b) => sign * (a.price - b.price));
  }
  const clear = () => {
    setSort(sorts[0]);
    setRange('Any price');
    setInStock(false);
    setOffer(false);
  };

  return (
    <Screen
      title="Shop"
      back={false}
      cart
      search={{ value: query, onChange: setQuery, placeholder: 'Search plants, seeds, tools' }}
    >
      <Chips options={['All', ...productGroups]} value={group} onChange={setGroup} />
      <View style={s.bar}>
        <Text style={s.count}>{list.length} products</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filters"
          onPress={() => setOpen(!open)}
          style={[s.filters, open && s.filtersOn]}
        >
          <Icon name="filters" size={18} color={colors.brand} />
          <Text style={s.filtersText}>Filters</Text>
        </Pressable>
      </View>
      {open && (
        <Card style={s.panel}>
          <View style={s.firstSection}>
            <SectionTitle icon="sort" tone="blue" title="Sort by" />
          </View>
          <Chips wrap options={sorts} value={sort} onChange={setSort} />
          <View style={s.tighter}>
            <SectionTitle icon="rupee" tone="yellow" title="Price" />
          </View>
          <Chips wrap options={Object.keys(ranges)} value={range} onChange={setRange} />
          <View style={s.checks}>
            <CheckRow label="Only items in stock" checked={inStock} onChange={setInStock} />
            <CheckRow label="Only items with an offer" checked={offer} onChange={setOffer} />
          </View>
          <View style={s.pair}>
            <PrimaryButton variant="outline" label="Clear" style={s.flex} onPress={clear} />
            <PrimaryButton label={`Show ${list.length}`} style={s.flex} onPress={() => setOpen(false)} />
          </View>
        </Card>
      )}
      <Grid items={list} />
      {list.length === 0 && (
        <Text style={s.none}>Try another word, category or price.</Text>
      )}
    </Screen>
  );
}

export function ProductScreen({ navigation, route }: Props<'Product'>) {
  const { addToCart, wishlist, toggleWish } = useApp();
  const catalog = useCatalog();
  const { settings } = catalog;
  const product = catalog.product(route.params.id);
  if (!product) {
    return <GonePage title="Shop" />;
  }
  const saved = wishlist.includes(product.id);
  const similar = catalog.suggestions(product.group, id => id === product.id).slice(0, 4);
  return (
    <Screen
      title={product.name}
      cart
      footer={
        product.soldOut ? (
          <PrimaryButton disabled label="Out of stock" onPress={() => {}} />
        ) : (
          <View style={s.pair}>
            <PrimaryButton
              variant="outline"
              label="Add to cart"
              style={s.flex}
              onPress={() => addToCart(product.id)}
            />
            <PrimaryButton
              label="Buy now"
              style={s.flex}
              onPress={() => navigation.navigate('Checkout', { buyNow: product.id })}
            />
          </View>
        )
      }
    >
      <View style={s.big}>
        <ProductPhoto product={product} iconSize={120} />
      </View>
      <View style={s.titleRow}>
        <Text style={s.title}>{product.name}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saved ? 'Remove from wishlist' : 'Save to wishlist'}
          hitSlop={10}
          onPress={() => toggleWish(product.id)}
        >
          <Icon
            name={saved ? 'heart' : 'heartOutline'}
            size={26}
            color={saved ? colors.danger : colors.muted}
          />
        </Pressable>
      </View>
      <View style={s.row}>
        <Text style={s.muted}>{product.note}</Text>
        {product.rating > 0 && (
          <>
            <Icon name="star" size={14} color={colors.sun} style={s.star} />
            <Text style={s.rating}>{product.rating.toFixed(1)}</Text>
          </>
        )}
      </View>
      <View style={[s.row, s.priceRow]}>
        <Text style={s.price}>{rupees(product.price)}</Text>
        <Text style={s.mrp}>{rupees(product.mrp)}</Text>
        <View style={s.off}>
          <Text style={s.offText}>{percentOff(product.price, product.mrp)}% off</Text>
        </View>
      </View>
      <SectionTitle icon="info" tone="blue" title="About" />
      <Text style={s.muted}>{product.about}</Text>
      <Card style={s.delivery}>
        <Icon name="truck" size={22} color={colors.accent} />
        <Text style={s.deliveryText}>
          Free delivery on orders of {rupees(settings.freeFrom)} or more
        </Text>
      </Card>
      {similar.length > 0 && (
        <>
          <SectionTitle icon="heartOutline" tone="red" title="You may also like" />
          <Grid items={similar} />
        </>
      )}
    </Screen>
  );
}

function useCartLines(buyNow?: string) {
  const { cart } = useApp();
  const { product: byId, settings } = useCatalog();
  const source = buyNow ? { [buyNow]: 1 } : cart;
  const lines = Object.entries(source).flatMap(([id, quantity]) => {
    const product = byId(id);
    return product ? [{ product, quantity }] : [];
  });
  const items = lines.reduce((t, l) => t + l.product.price * l.quantity, 0);
  const saving = lines.reduce(
    (t, l) => t + (l.product.mrp - l.product.price) * l.quantity,
    0,
  );
  return { lines, items, saving, delivery: deliveryFor(items, settings) };
}

export function CartScreen({ navigation }: Props<'Cart'>) {
  const { address, cart, cartCount, setQuantity } = useApp();
  const { suggestions, settings } = useCatalog();
  const { lines, items, saving, delivery } = useCartLines();
  const goShop = () => navigation.navigate('Tabs', { screen: 'Shop' });
  if (lines.length === 0) {
    return (
      <Screen title="Cart">
        <EmptyState
          icon="cart"
          tone="green"
          title="Your cart is empty"
          text="Add plants, seeds or tools from the shop."
          action="Go to shop"
          onAction={goShop}
        />
      </Screen>
    );
  }
  const sellers = [...new Set(lines.map(l => l.product.seller?.id))];
  const mixed = sellers.length > 1;
  const more = suggestions(lines[0].product.group, id => id in cart)
    .filter(p => sellers.includes(p.seller?.id))
    .slice(0, 6);
  const progress = settings.freeFrom ? Math.min(1, items / settings.freeFrom) : 1;
  return (
    <Screen
      title={`Cart (${cartCount} ${cartCount === 1 ? 'item' : 'items'})`}
      footer={
        <View style={s.row}>
          <View style={s.footerPrice}>
            <Text style={s.footerAmount}>{rupees(items + delivery)}</Text>
            <Text style={s.small}>You save {rupees(saving)}</Text>
          </View>
          <PrimaryButton
            label={mixed ? 'One seller at a time' : 'Checkout'}
            disabled={mixed}
            style={s.flex}
            onPress={() => navigation.navigate('Checkout')}
          />
        </View>
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={address ? 'Change delivery address' : 'Add delivery address'}
        onPress={() => navigation.navigate('Addresses')}
      >
        <Card style={s.row}>
          <Icon name="pin" size={22} color={colors.greenIcon} />
          <View style={s.address}>
            <Text style={s.itemName}>
              {address ? `Deliver to ${address.kind}` : 'Where should we deliver?'}
            </Text>
            <Text style={s.small}>
              {address ? `${address.line}, ${address.city}` : 'Add your address'}
            </Text>
          </View>
          <Text style={s.link}>{address ? 'Change' : 'Add'}</Text>
        </Card>
      </Pressable>
      <View style={s.free}>
        <View style={s.row}>
          <Icon name="truck" size={22} color={colors.accent} />
          <Text style={s.deliveryText}>
            {delivery
              ? `Add ${rupees(settings.freeFrom - items)} more for free delivery`
              : 'You get free delivery'}
          </Text>
        </View>
        <View style={s.track}>
          <View style={[s.bar2, { width: `${progress * 100}%` }]} />
        </View>
      </View>
      {mixed && (
        <Note text="Each seller sends an own parcel. Order from one seller now: remove the products of the others, and order them after that." />
      )}
      {lines.map(({ product, quantity }) => (
        <Card key={product.id} style={s.item}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`See ${product.name}`}
            onPress={() => navigation.navigate('Product', { id: product.id })}
            style={s.itemPhoto}
          >
            <ProductPhoto product={product} iconSize={44} />
          </Pressable>
          <View style={s.itemBody}>
            <View>
              <View style={s.row}>
              <Text style={[s.itemName, s.flex]}>{product.name}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${product.name}`}
                hitSlop={10}
                onPress={() => setQuantity(product.id, 0)}
              >
                <Icon name="trash" size={20} color={colors.muted} />
              </Pressable>
            </View>
              <Text style={[s.small, product.soldOut && s.soldOut]}>
                {product.soldOut ? 'Out of stock' : product.note}
              </Text>
              {(mixed || product.seller) && (
                <Text style={s.small}>{`Sold by ${product.seller?.name ?? 'Agro Total'}`}</Text>
              )}
            </View>
            <View style={s.itemBottom}>
              <View>
                <Text style={s.itemPrice}>{rupees(product.price)}</Text>
                <Text style={[s.small, s.strike]}>{rupees(product.mrp)}</Text>
              </View>
              <Stepper
                value={quantity}
                min={0}
                onChange={n => setQuantity(product.id, n)}
              />
            </View>
          </View>
        </Card>
      ))}
      {more.length > 0 && (
        <>
          <SectionTitle icon="plusBox" tone="yellow" title="Add to this order" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.bleed}
            contentContainerStyle={s.rowContent}
          >
            {more.map(p => (
              <ProductCard key={p.id} product={p} width={152} />
            ))}
          </ScrollView>
        </>
      )}
      <PriceDetails
        lines={[
          { label: 'Items', amount: items },
          { label: 'Delivery', amount: delivery },
        ]}
      />
      {saving > 0 && (
        <View style={s.save}>
          <Icon name="tag" size={18} color={colors.brand} />
          <Text style={s.deliveryText}>You save {rupees(saving)} on this order</Text>
        </View>
      )}
    </Screen>
  );
}

export function CheckoutScreen({ route }: Props<'Checkout'>) {
  const { lines, items, delivery } = useCartLines(route.params?.buyNow);
  const count = lines.reduce((t, l) => t + l.quantity, 0);
  const first = lines[0]?.product;
  const title = lines.length > 1 ? `${first?.name} and ${lines.length - 1} more` : first?.name;
  const gone = lines.find(l => l.product.soldOut);
  const { clearCart } = useApp();
  const { couponsFor } = useCatalog();
  const { busy, book } = useBook();
  const pay = usePayment({
    coupons: couponsFor('order'),
    couponBase: items,
    lines: [
      { label: 'Items', amount: items },
      { label: 'Delivery', amount: delivery },
    ],
  });
  const place = () =>
    book(
      { kind: 'order', items: Object.fromEntries(lines.map(l => [l.product.id, l.quantity])) },
      pay.payment,
      route.params?.buyNow ? undefined : clearCart,
    );
  return (
    <Screen
      title="Checkout"
      footer={
        <SubmitButton
          label="Place order"
          total={pay.total}
          busy={busy}
          missing={
            (!first && 'Your cart is empty') || (gone && `${gone.product.name} is out of stock`)
          }
          onPress={place}
        />
      }
    >
      {first && (
        <Hero
          photo={first.photo ?? require('../assets/photos/s5.jpg')}
          thumb={first.photo}
          title={title}
          text="Delivery in 2 to 4 days"
          tags={[`${count} items`]}
        />
      )}
      <AddressSection title="Deliver to" />
      <SectionTitle icon="package" tone="yellow" title="Your items" />
      <Card>
        {lines.map(({ product, quantity }, i) => (
          <View key={product.id} style={[s.row, i > 0 && s.itemGap]}>
            <View style={s.thumb}>
              <ProductPhoto product={product} iconSize={30} />
            </View>
            <View style={s.flex}>
              <Text style={s.itemName}>{product.name}</Text>
              <Text style={s.small}>{product.note}, quantity {quantity}</Text>
            </View>
            <Text style={s.itemName}>{rupees(product.price * quantity)}</Text>
          </View>
        ))}
      </Card>
      {pay.section}
    </Screen>
  );
}

export function WishlistScreen() {
  const navigation = useNavigation<any>();
  const { wishlist } = useApp();
  const { products } = useCatalog();
  const items = products.filter(p => wishlist.includes(p.id));
  return (
    <Screen title="Wishlist" cart>
      {items.length ? (
        <Grid items={items} />
      ) : (
        <EmptyState
          icon="heartOutline"
          tone="red"
          title="Nothing saved yet"
          text="Tap the heart on a product to save it here."
          action="Go to shop"
          onAction={() => navigation.navigate('Tabs', { screen: 'Shop' })}
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  soldOut: { color: colors.danger },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  bar: { marginVertical: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 24, color: colors.dark },
  filters: { height: 38, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center' },
  filtersOn: { borderColor: colors.accent, backgroundColor: colors.selected },
  filtersText: { marginLeft: 6, fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  panel: { marginBottom: 20 },
  firstSection: { marginTop: -20 },
  checks: { marginVertical: 7 },
  tighter: { marginTop: -4 },
  pair: { flexDirection: 'row', gap: 11 },
  none: { textAlign: 'center', fontFamily: fonts.regular, fontSize: 14, color: colors.muted },
  big: { height: 301, borderRadius: 20, overflow: 'hidden' },
  titleRow: { marginTop: 19, marginBottom: 5, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: fonts.semibold, fontSize: 20, lineHeight: 30, color: colors.text },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
  star: { marginLeft: 10, marginRight: 3 },
  rating: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.text },
  priceRow: { marginTop: 5 },
  price: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 33, color: colors.brand },
  mrp: { marginHorizontal: 10, fontFamily: fonts.regular, fontSize: 14, color: colors.muted, textDecorationLine: 'line-through' },
  off: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 7, backgroundColor: colors.yellowTile },
  offText: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 17, color: colors.noteText },
  delivery: { marginTop: 18, flexDirection: 'row', alignItems: 'center' },
  deliveryText: { flex: 1, marginLeft: 10, fontFamily: fonts.medium, fontSize: 13, lineHeight: 20, color: colors.text },
  address: { flex: 1, marginHorizontal: 10 },
  link: { fontFamily: fonts.bold, fontSize: 13.5, color: colors.accent },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  strike: { textDecorationLine: 'line-through' },
  free: { marginTop: 20, padding: 14, borderRadius: 16, backgroundColor: colors.selected },
  track: { height: 6, marginTop: 9, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.white },
  bar2: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
  item: { marginTop: 20, padding: 11, flexDirection: 'row' },
  itemPhoto: { width: 92, height: 100, borderRadius: 14, overflow: 'hidden' },
  itemBody: { flex: 1, marginLeft: 12, justifyContent: 'space-between' },
  itemName: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  itemPrice: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21, color: colors.brand },
  itemBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemGap: { marginTop: 12 },
  thumb: { width: 60, height: 60, marginRight: 10, borderRadius: 12, overflow: 'hidden' },
  bleed: { marginHorizontal: -16 },
  rowContent: { paddingTop: 2, paddingHorizontal: 16, paddingBottom: 6, gap: 12 },
  save: { marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: colors.note, flexDirection: 'row', alignItems: 'center' },
  footerPrice: { marginRight: 14 },
  footerAmount: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: colors.brand },
});
