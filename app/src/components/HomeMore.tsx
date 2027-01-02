import React, { useState } from 'react';
import { Image, ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { percentOff, rupees } from '../pricing';
import { useApp } from '../state/AppState';
import { Product, useCatalog } from '../state/Catalog';
import { colors, fonts, shadow, Tone, tones } from '../theme';
import { couponUsed } from './forms';
import Icon, { isIcon } from './Icon';
import ProductCard from './ProductCard';
import { IconTile } from './ui';

/** Products the last list starts with, and how many come with each scroll to the end. */
export const PAGE = 6;

export function Heading({ title, onSeeAll }: { title: string; onSeeAll?: () => void }) {
  return (
    <View style={s.heading}>
      <Text style={s.headingText}>{title}</Text>
      {onSeeAll && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`See all, ${title}`}
          hitSlop={10}
          onPress={onSeeAll}
          style={s.row}
        >
          <Text style={s.seeAll}>See all</Text>
          <Icon name="arrowRight" size={14} color={colors.accent} style={s.arrow} />
        </Pressable>
      )}
    </View>
  );
}

/** One heading with a row that moves sideways. Nothing at all when the admin has no items for it. */
function Row<T>({ title, items, onSeeAll, children }: {
  title: string; items: T[]; onSeeAll?: () => void; children: (item: T, i: number) => React.ReactNode;
}) {
  if (!items.length) {
    return null;
  }
  return (
    <>
      <Heading title={title} onSeeAll={onSeeAll} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.list}>
        {items.map(children)}
      </ScrollView>
    </>
  );
}

function PhotoCard({ photo, title, text, tag, label, onPress }: {
  photo: ImageSourcePropType; title: string; text: string; tag?: string; label: string; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.photoCard}>
      <Image source={photo} style={s.photo} />
      {!!tag && <View style={s.tag}><Text style={s.tagText}>{tag}</Text></View>}
      <Text style={s.cardTitle} numberOfLines={1}>{title}</Text>
      <Text style={s.cardText} numberOfLines={1}>{text}</Text>
    </Pressable>
  );
}

const COUPON_PAGES: Record<string, [route: string, button: string]> = {
  service: ['Services', 'Book a service'],
  amc: ['Amc', 'See AMC plans'],
  order: ['Shop', 'Shop now'],
  rental: ['Rental', 'Rent a machine'],
  drone: ['Drone', 'Book a drone'],
};
const COUPON_TONES: Tone[] = ['yellow', 'green', 'blue', 'purple'];

type Props = {
  /** How many products the last list shows. */
  shown: number;
  onOpen: (route: string) => void;
  onShop: (group?: string) => void;
};

/**
 * The lower part of Home. Everything comes from the lists of the admin panel, so a change there
 * shows up here; an empty list leaves no gap.
 */
export default function HomeMore({ shown, onOpen, onShop }: Props) {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { bookings } = useApp();
  const {
    services, products, productGroups, bestSellers, machines, plans, sprays, coupons, vendors, notices, faqs,
  } = useCatalog();
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  const top = new Set(bestSellers.map(p => p.id));
  const off = (p: Product) => percentOff(p.price, p.mrp);
  const deals = products
    .filter(p => !p.soldOut && !top.has(p.id) && off(p) > 0)
    .sort((a, b) => off(b) - off(a))
    .slice(0, 6);
  const dealIds = new Set(deals.map(p => p.id));
  const rest = products.filter(p => !top.has(p.id) && !dealIds.has(p.id));
  const offers = coupons.filter(c => COUPON_PAGES[c.kinds[0]] && !(c.once && couponUsed(bookings, c.name)));
  const columns = Math.max(2, Math.floor(width / 200));
  const cardWidth = (width - 20 - 9 * (columns - 1)) / columns;

  return (
    <>
      <Row title="Shop by Category" items={productGroups} onSeeAll={() => onShop()}>
        {group => {
          const inGroup = products.filter(p => p.group === group);
          const first = inGroup.find(p => p.photo) ?? inGroup[0];
          return (
            <Pressable
              key={group}
              accessibilityRole="button"
              accessibilityLabel={`Shop ${group}`}
              onPress={() => onShop(group)}
              style={s.category}
            >
              {first.photo
                ? <Image source={first.photo} style={s.categoryPhoto} />
                : <View style={[s.categoryPhoto, s.categoryIcon]}><Icon name={first.icon} size={30} color={colors.accent} /></View>}
              <Text style={s.categoryText} numberOfLines={1}>{group}</Text>
              <Text style={s.cardText}>{inGroup.length} {inGroup.length === 1 ? 'item' : 'items'}</Text>
            </Pressable>
          );
        }}
      </Row>

      <Row title="Offers for You" items={offers}>
        {(c, i) => {
          const [route, button] = COUPON_PAGES[c.kinds[0]];
          const tone = tones[COUPON_TONES[i % COUPON_TONES.length]];
          return (
            <Pressable
              key={c.name}
              accessibilityRole="button"
              accessibilityLabel={`Offer ${c.name}`}
              onPress={() => (route === 'Shop' ? onShop() : onOpen(route))}
              style={[s.offer, { backgroundColor: tone.bg }]}
            >
              <Text style={s.offerText} numberOfLines={2}>{c.text}</Text>
              <View style={s.offerEnd}>
                <View style={[s.code, { borderColor: tone.fg }]}>
                  <Text style={[s.codeText, { color: tone.fg }]}>{c.name}</Text>
                </View>
                <Text style={[s.offerButton, { color: tone.fg }]}>{button}</Text>
              </View>
            </Pressable>
          );
        }}
      </Row>

      <Row title="Biggest Savings" items={deals} onSeeAll={() => onShop()}>
        {p => <ProductCard key={p.id} compact width={112} product={p} />}
      </Row>

      <Row title="Machines on Rent" items={machines} onSeeAll={() => onOpen('Rental')}>
        {m => (
          <PhotoCard
            key={m.id}
            photo={m.photo}
            title={m.name}
            text={`${rupees(m.rates.Day)} a day`}
            tag={m.available ? undefined : 'Booked now'}
            label={`Rent ${m.name}`}
            onPress={() => navigation.navigate('Machine', { id: m.id })}
          />
        )}
      </Row>

      <Row title="Garden Care Plans" items={plans} onSeeAll={() => onOpen('Amc')}>
        {(p, i) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`Plan ${p.name}`}
            onPress={() => onOpen('Amc')}
            style={[s.plan, i % 2 === 1 && s.planDark]}
          >
            <Text style={[s.planName, i % 2 === 1 && s.onDark]}>{p.name}</Text>
            <Text style={[s.planPrice, i % 2 === 1 && s.onDark]}>
              {rupees(p.monthly)}<Text style={s.planUnit}> / month</Text>
            </Text>
            <View style={s.point}>
              <Icon name="checkCircle" size={14} color={i % 2 === 1 ? colors.lime : colors.accent} />
              <Text style={[s.pointText, i % 2 === 1 && s.onDark]}>{p.visits} visits a month</Text>
            </View>
            {p.points.slice(0, 1).map(text => (
              <View key={text} style={s.point}>
                <Icon name="checkCircle" size={14} color={i % 2 === 1 ? colors.lime : colors.accent} />
                <Text style={[s.pointText, i % 2 === 1 && s.onDark]} numberOfLines={1}>{text}</Text>
              </View>
            ))}
          </Pressable>
        )}
      </Row>

      <Row title="Drone Spraying" items={sprays} onSeeAll={() => onOpen('Drone')}>
        {(x, i) => (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityLabel={`Spray ${x.name}`}
            onPress={() => onOpen('Drone')}
            style={s.spray}
          >
            <IconTile icon={isIcon(x.icon) ? x.icon : 'spray'} tone={COUPON_TONES[i % COUPON_TONES.length]} />
            <View>
              <Text style={s.sprayName}>{x.name}</Text>
              <Text style={s.cardText}>{rupees(x.rate)} an acre</Text>
            </View>
          </Pressable>
        )}
      </Row>

      <Row title="More Services" items={services.filter(x => x.home === null)} onSeeAll={() => onOpen('Services')}>
        {x => (
          <PhotoCard
            key={x.id}
            photo={x.photo}
            title={x.name}
            text={`${rupees(x.price)} ${x.unit}`}
            label={`Service ${x.name}`}
            onPress={() => navigation.navigate('Service', { id: x.id })}
          />
        )}
      </Row>

      <Row title="Our Vendors" items={vendors.slice(0, 10)}>
        {v => (
          <View key={v.id} style={s.spray}>
            <IconTile icon="storefront" tone="green" />
            <View>
              <Text style={s.sprayName}>{v.name}</Text>
              <Text style={s.cardText}>{v.city}</Text>
            </View>
          </View>
        )}
      </Row>

      <Row title="Latest News" items={notices.slice(0, 5)} onSeeAll={() => onOpen('Updates')}>
        {n => (
          <Pressable
            key={n.id}
            accessibilityRole="button"
            accessibilityLabel={`News ${n.name}`}
            onPress={() => onOpen('Updates')}
            style={s.news}
          >
            <Text style={s.sprayName} numberOfLines={1}>{n.name}</Text>
            <Text style={s.newsText} numberOfLines={2}>{n.text}</Text>
          </Pressable>
        )}
      </Row>

      {faqs.length > 0 && (
        <>
          <Heading title="Common Questions" onSeeAll={() => onOpen('Help')} />
          <View style={s.faqs}>
            {faqs.slice(0, 4).map((f, i) => {
              const open = openFaq === f.id;
              return (
                <Pressable
                  key={f.id}
                  accessibilityRole="button"
                  accessibilityLabel={f.name}
                  accessibilityState={{ expanded: open }}
                  onPress={() => setOpenFaq(open ? null : f.id)}
                  style={[s.faq, i > 0 && s.faqLine]}
                >
                  <View style={s.row}>
                    <Text style={s.question}>{f.name}</Text>
                    <Icon name={open ? 'minus' : 'plus'} size={18} color={colors.accent} />
                  </View>
                  {open && <Text style={s.answer}>{f.answer}</Text>}
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {rest.length > 0 && (
        <>
          <Heading title="More for Your Garden" onSeeAll={() => onShop()} />
          <View style={s.grid}>
            {rest.slice(0, shown).map(p => <ProductCard key={p.id} width={cardWidth} product={p} />)}
          </View>
        </>
      )}

      {shown >= rest.length && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Talk to us"
          onPress={() => onOpen('Help')}
          style={s.help}
        >
          <Icon name="lifebuoy" size={26} color={colors.lime} />
          <View style={s.flex}>
            <Text style={s.helpTitle}>Did not find what you need?</Text>
            <Text style={s.helpText}>Write to our team</Text>
          </View>
          <Icon name="chevronRight" size={22} color={colors.white} />
        </Pressable>
      )}
    </>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { marginLeft: 3 },
  heading: {
    marginTop: 13, marginBottom: 7, marginHorizontal: 12, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  headingText: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.dark },
  seeAll: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 18, color: colors.accent },
  list: { paddingHorizontal: 10, paddingBottom: 6, gap: 8 },
  cardTitle: { marginTop: 5, paddingHorizontal: 5, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.text },
  cardText: { paddingHorizontal: 5, fontFamily: fonts.regular, fontSize: 11, lineHeight: 15, color: colors.muted },
  photoCard: { width: 140, padding: 4, paddingBottom: 8, borderRadius: 14, backgroundColor: colors.white, ...shadow },
  photo: { width: '100%', height: 84, borderRadius: 11 },
  tag: { position: 'absolute', top: 9, left: 9, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.dangerTile },
  tagText: { fontFamily: fonts.bold, fontSize: 10, lineHeight: 14, color: colors.danger },
  category: { width: 82, alignItems: 'center' },
  categoryPhoto: { width: 66, height: 66, borderRadius: 33 },
  categoryIcon: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.selected },
  categoryText: { marginTop: 5, fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.text },
  offer: { width: 232, minHeight: 92, padding: 13, borderRadius: 14, justifyContent: 'space-between' },
  offerText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  offerEnd: { marginTop: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  code: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 7, borderWidth: 1, borderStyle: 'dashed' },
  codeText: { fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 16 },
  offerButton: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17 },
  plan: { width: 178, padding: 13, borderRadius: 14, backgroundColor: colors.white, ...shadow },
  planDark: { backgroundColor: colors.brand },
  onDark: { color: colors.white },
  planName: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: colors.text },
  planPrice: { marginVertical: 3, fontFamily: fonts.extrabold, fontSize: 19, lineHeight: 26, color: colors.brand },
  planUnit: { fontFamily: fonts.medium, fontSize: 12 },
  point: { marginTop: 3, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pointText: { flex: 1, fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 16, color: colors.text },
  spray: {
    flexDirection: 'row', alignItems: 'center', gap: 5, padding: 10, paddingRight: 14, borderRadius: 14,
    backgroundColor: colors.white, ...shadow,
  },
  sprayName: { paddingHorizontal: 5, fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17, color: colors.text },
  news: { width: 232, padding: 10, borderRadius: 14, backgroundColor: colors.note },
  newsText: { marginTop: 2, paddingHorizontal: 5, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.text },
  faqs: { marginHorizontal: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.white, ...shadow },
  faq: { minHeight: 48, paddingVertical: 13, justifyContent: 'center' },
  faqLine: { borderTopWidth: 1, borderTopColor: colors.line },
  question: { flex: 1, marginRight: 10, fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, color: colors.text },
  answer: { marginTop: 6, fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 19, color: colors.muted },
  grid: { paddingHorizontal: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  help: {
    marginTop: 16, marginHorizontal: 10, padding: 15, borderRadius: 14, flexDirection: 'row', alignItems: 'center',
    gap: 12, backgroundColor: colors.brand,
  },
  helpTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.white },
  helpText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.white },
});
