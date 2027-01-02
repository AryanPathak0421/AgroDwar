import React, { useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HomeBanners from '../components/HomeBanner';
import HomeMore, { Heading, PAGE } from '../components/HomeMore';
import Icon from '../components/Icon';
import Logo from '../components/Logo';
import { hasMaps } from '../maps';
import ProductCard from '../components/ProductCard';
import QuickIcon, { QuickIconName } from '../components/QuickIcons';
import { CartButton } from '../components/ui';
import { isActive, statusText } from '../data/bookings';
import { useApp } from '../state/AppState';
import { useCatalog } from '../state/Catalog';
import { colors, fonts, shadow } from '../theme';

const quick: { label: string; icon: QuickIconName; route: string }[] = [
  { label: 'Book Service', icon: 'service', route: 'Services' },
  { label: 'Buy Plants', icon: 'plants', route: 'Shop' },
  { label: 'AMC Plans', icon: 'amc', route: 'Amc' },
  { label: 'Rent Tools', icon: 'tools', route: 'Rental' },
];

const farm = [
  { title: 'Tractor Rental', text: 'By hour, day or month', photo: require('../assets/photos/e1.jpg'), route: 'Rental' },
  { title: 'Drone Spraying', text: 'Priced by the acre', photo: require('../assets/photos/drone.jpg'), route: 'Drone' },
  { title: 'Business Projects', text: 'Hotels, offices, societies', photo: require('../assets/photos/s11.jpg'), route: 'Business' },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { name, address, bookings, seen } = useApp();
  const { services, products, homeServices, bestSellers, banners, notices, refresh } = useCatalog();
  const current = bookings.find(isActive);
  const updates = bookings.reduce((t, b) => t + b.history.length, 0) + notices.length;
  const news = Math.max(0, updates - seen);
  const openLink = (link: string) => (link === 'Shop' ? openShop() : navigation.navigate(link));
  const [query, setQuery] = useState('');
  // New params each time: with the same object a second press would do nothing.
  const openShop = (group = 'All') => navigation.navigate('Tabs', { screen: 'Shop', params: { group } });
  const [shown, setShown] = useState(PAGE);
  const [pulling, setPulling] = useState(false);
  const reload = async () => {
    setPulling(true);
    await refresh();
    setPulling(false);
  };
  /** The page grows a little before its end is reached. */
  const onScroll = ({ nativeEvent: e }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - 400 && shown < products.length) {
      setShown(shown + PAGE);
    }
  };

  const q = query.trim().toLowerCase();
  const found = q
    ? [
        ...services.filter(x => x.name.toLowerCase().includes(q)).map(x => ({ id: x.id, name: x.name, route: 'Service' })),
        ...products.filter(x => x.name.toLowerCase().includes(q)).map(x => ({ id: x.id, name: x.name, route: 'Product' })),
      ]
    : [];

  return (
    <View style={s.root}>
      <StatusBar barStyle="light-content" />
      <View style={{ height: insets.top + 103 }}>
        <Image source={require('../assets/photos/header.jpg')} style={s.headerPhoto} />
        <LinearGradient
          colors={['rgba(251,251,248,0)', colors.bg]}
          style={s.headerFade}
        />
        <View style={[s.top, { paddingTop: insets.top + 5 }]}>
          <Logo width={38} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change address"
            onPress={() => navigation.navigate(hasMaps() ? 'Map' : 'Addresses')}
            style={s.greeting}
          >
            <Text style={s.hello} numberOfLines={1}>Namaste, {name} 👋</Text>
            <View style={s.row}>
              <Icon name="pin" size={13.5} color="#B5E61D" />
              <Text style={s.place} numberOfLines={1}>
                {address ? `${address.line}, ${address.city}` : 'Add your address'}
              </Text>
              <Icon name="chevronDown" size={15} color={colors.white} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Updates, ${news} new`}
            onPress={() => navigation.navigate('Updates')}
            style={s.bell}
          >
            <Icon name="bell" size={19} color={colors.dark} />
            {news > 0 && (
              <View style={s.badge}>
                <Text style={s.badgeText}>{news}</Text>
              </View>
            )}
          </Pressable>
          <CartButton size={33} />
        </View>
        <View style={s.searchRow}>
          <View style={s.search}>
            <Icon name="magnify" size={19.5} color={colors.brand} />
            <TextInput
              accessibilityLabel="Search for services, plants, pots, tools..."
              value={query}
              onChangeText={setQuery}
              placeholder="Search for services, plants, pots, tools..."
              placeholderTextColor={colors.placeholder}
              style={s.searchInput}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Shop by category"
            onPress={() => openShop()}
            style={s.tune}
          >
            <Icon name="tune" size={20} color={colors.white} />
          </Pressable>
        </View>
      </View>

      {q ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.results}>
          {found.length === 0 && (
            <Text style={s.none}>Try another word, for example rose, lawn or tractor.</Text>
          )}
          {found.map(f => (
            <Pressable
              key={f.route + f.id}
              accessibilityRole="button"
              onPress={() => navigation.navigate(f.route, { id: f.id })}
              style={s.result}
            >
              <Text style={s.resultText}>{f.name}</Text>
              <Icon name="chevronRight" size={20} color={colors.muted} />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <ScrollView
          testID="home"
          contentContainerStyle={s.content}
          scrollEventThrottle={100}
          onScroll={onScroll}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={reload} colors={[colors.accent]} />}
        >
          <HomeBanners banners={banners.filter(b => b.place === 'top')} onOpen={openLink} />

          <View style={s.quick}>
            {quick.map((item, i) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={() => openLink(item.route)}
                style={[s.quickItem, i > 0 && s.quickLine]}
              >
                <QuickIcon name={item.icon} size={23} />
                <Text style={s.quickText}>{item.label}</Text>
              </Pressable>
            ))}
          </View>

          {current && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${current.title}`}
              onPress={() => navigation.navigate('Booking', { id: current.id })}
              style={s.current}
            >
              <Icon name="package" size={24} color={colors.brand} />
              <View style={s.currentBody}>
                <Text style={s.currentTitle} numberOfLines={1}>{current.title}</Text>
                <Text style={s.currentText}>{statusText(current)}</Text>
              </View>
              <Text style={s.track}>Track</Text>
            </Pressable>
          )}

          <Heading title="Explore Our Services" onSeeAll={() => navigation.navigate('Services')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hList}>
            {homeServices.map(item => {
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={item.name}
                  onPress={() => navigation.navigate('Service', { id: item.id })}
                  style={s.service}
                >
                  <Image source={item.photo} style={s.servicePhoto} />
                  <View style={s.serviceLabel}>
                    <Text style={s.serviceText}>{item.name}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {banners.filter(b => b.place === 'amc').map(b => (
            <Pressable
              key={b.id}
              accessibilityRole="button"
              accessibilityLabel={b.button}
              onPress={() => openLink(b.link)}
              style={s.amc}
            >
              <Image source={b.photo ?? require('../assets/photos/amc.jpg')} style={s.amcPhoto} />
              <Text style={s.amcTitle}>{b.name}</Text>
              <Text style={s.amcText}>{b.text}</Text>
              <View style={s.amcButton}>
                <Text style={s.amcButtonText}>{b.button}</Text>
                <Icon name="arrowRight" size={14} color={colors.white} style={s.arrow} />
              </View>
            </Pressable>
          ))}

          <Heading title="Best Selling Plants" onSeeAll={() => openShop()} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hList}>
            {bestSellers.map(p => (
              <ProductCard key={p.id} compact width={99} product={p} />
            ))}
          </ScrollView>

          <Heading title="For Farms and Business" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hList}>
            {farm.map(f => (
              <Pressable
                key={f.title}
                accessibilityRole="button"
                accessibilityLabel={f.title}
                onPress={() => navigation.navigate(f.route)}
                style={s.farm}
              >
                <Image source={f.photo} style={s.farmPhoto} />
                <Text style={s.farmTitle}>{f.title}</Text>
                <Text style={s.farmText}>{f.text}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <HomeMore shown={shown} onOpen={route => navigation.navigate(route)} onShop={openShop} />
        </ScrollView>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 9, color: colors.white },
  current: { marginTop: 11, marginHorizontal: 10, paddingVertical: 9, paddingHorizontal: 15, borderRadius: 14, backgroundColor: colors.note, flexDirection: 'row', alignItems: 'center', ...shadow },
  currentBody: { flex: 1, marginHorizontal: 9 },
  currentTitle: { fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 19, color: colors.text },
  currentText: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16.5, color: colors.muted },
  track: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.accent },
  root: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { marginLeft: 3 },
  headerPhoto: { position: 'absolute', width: '100%', height: '100%' },
  headerFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 22 },
  top: { paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' },
  greeting: { flex: 1, marginLeft: 9.5, marginRight: 8 },
  hello: { fontFamily: fonts.bold, fontSize: 15.5, lineHeight: 20, color: colors.white },
  place: { marginHorizontal: 3, fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 19, color: colors.white },
  bell: {
    width: 33,
    height: 33,
    marginRight: 9,
    borderRadius: 17,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: { marginTop: 11, paddingHorizontal: 12, flexDirection: 'row' },
  search: {
    flex: 1,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: { flex: 1, marginLeft: 8, paddingVertical: 0, fontFamily: fonts.regular, fontSize: 12.5, color: colors.text },
  tune: {
    width: 42,
    height: 36,
    marginLeft: 7,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.white,
    backgroundColor: '#0B5A1E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingTop: 4, paddingBottom: 28 },
  quick: {
    height: 67,
    marginTop: 10.5,
    marginHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadow,
  },
  quickItem: { flex: 1, height: 45, alignItems: 'center', justifyContent: 'space-between' },
  quickLine: { borderLeftWidth: 1, borderLeftColor: colors.line },
  quickText: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 16, color: colors.text },
  hList: { paddingHorizontal: 10, paddingBottom: 4, gap: 5.5 },
  service: { width: 98, height: 102, padding: 3, borderRadius: 14, backgroundColor: colors.white, ...shadow },
  servicePhoto: { width: '100%', height: 64, borderRadius: 11 },
  serviceLabel: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  serviceText: { paddingHorizontal: 6, textAlign: 'center', fontFamily: fonts.bold, fontSize: 10, lineHeight: 12.7, color: colors.text },
  amc: {
    height: 87,
    marginTop: 7,
    marginHorizontal: 10,
    paddingHorizontal: 13,
    paddingTop: 10,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#D3ECC4',
  },
  amcPhoto: { position: 'absolute', left: 0, right: 0, top: 0, width: undefined, height: 87 },
  amcTitle: { fontFamily: fonts.bold, fontSize: 14.5, lineHeight: 20, color: colors.dark },
  amcText: { fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 18, color: colors.text },
  amcButton: {
    alignSelf: 'flex-start',
    height: 25,
    marginTop: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.dark,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amcButtonText: { fontFamily: fonts.bold, fontSize: 11, color: colors.white },
  farm: { width: 140, height: 117, padding: 3, borderRadius: 14, backgroundColor: colors.white, ...shadow },
  farmPhoto: { width: '100%', height: 78, borderRadius: 11 },
  farmTitle: { marginTop: 3, textAlign: 'center', fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 13, color: colors.text },
  farmText: { textAlign: 'center', fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 13.5, color: colors.muted },
  results: { padding: 12 },
  none: { padding: 16, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13.5, color: colors.muted },
  result: {
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    ...shadow,
  },
  resultText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
});
