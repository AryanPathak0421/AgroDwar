import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Keyboard, PermissionsAndroid, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { useNavigation } from '@react-navigation/native';
import MapView, { PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dialog } from '../components/Dialog';
import { api, FoundPlace, Suggestion } from '../api';
import Icon from '../components/Icon';
import PrimaryButton from '../components/PrimaryButton';
import { newSession, Point } from '../maps';
import { useApp } from '../state/AppState';
import { colors, fonts } from '../theme';

/** The whole country, until we know better. */
const INDIA: Region = { latitude: 22.6, longitude: 78.9, latitudeDelta: 24, longitudeDelta: 24 };
/** Wider than this, the pin points at a district and not at a place. */
const TOO_WIDE = 0.3;
const closeTo = ({ latitude, longitude }: Point): Region => ({
  latitude, longitude, latitudeDelta: 0.006, longitudeDelta: 0.006,
});

async function mayLocate() {
  if (Platform.OS !== 'android') {
    return true;
  }
  const { ACCESS_FINE_LOCATION: fine, ACCESS_COARSE_LOCATION: coarse } = PermissionsAndroid.PERMISSIONS;
  const answer = await PermissionsAndroid.requestMultiple([fine, coarse]);
  return answer[fine] === 'granted' || answer[coarse] === 'granted';
}

const whereAmI = () =>
  new Promise<Point>((resolve, reject) =>
    Geolocation.getCurrentPosition(p => resolve(p.coords), reject, {
      enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000,
    }),
  );

/** Move the map under the pin, search, or use the phone's location. The address form comes next. */
export default function MapScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { address, addresses, lookUp } = useApp();
  const start = address?.lat != null && address.lng != null
    ? closeTo({ latitude: address.lat, longitude: address.lng })
    : INDIA;
  const map = useRef<MapView>(null);
  const centre = useRef<Region>(start);
  const [wide, setWide] = useState(start.latitudeDelta > TOO_WIDE);
  const [place, setPlace] = useState<FoundPlace | null>(null);
  const [problem, setProblem] = useState('');
  const [locating, setLocating] = useState(false);
  const [text, setText] = useState('');
  const [found, setFound] = useState<Suggestion[]>([]);
  const session = useRef(newSession());
  // Only the newest question counts: answers may come in another order.
  const asked = useRef(0);
  const searched = useRef(0);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const look = useCallback(async (region: Region) => {
    centre.current = region;
    const turn = ++asked.current;
    const far = region.latitudeDelta > TOO_WIDE;
    setWide(far);
    setPlace(null);
    setProblem('');
    if (far) {
      return;
    }
    // The map often stops for a moment while it is being moved.
    await new Promise<void>(done => setTimeout(done, 400));
    if (turn !== asked.current || !open.current) {
      return;
    }
    try {
      const next = await lookUp(login => api.placeAt(login, region.latitude, region.longitude));
      if (turn === asked.current) {
        setPlace(next);
      }
    } catch (error: any) {
      if (turn === asked.current) {
        setProblem(error.message);
      }
    }
  }, [lookUp]);

  const goTo = (point: Point) => map.current?.animateToRegion(closeTo(point), 600);

  const locate = useCallback(async (quiet: boolean) => {
    setLocating(true);
    try {
      if (!(await mayLocate())) {
        if (!quiet) {
          Dialog.alert('Location is not allowed', 'Allow it in the phone settings, or search for your place.', undefined, { icon: 'pin' });
        }
        return;
      }
      const point = await whereAmI();
      if (open.current) {
        goTo(point);
      }
    } catch {
      if (!quiet && open.current) {
        Dialog.alert('Location not found', 'Turn on the location of the phone, or search for your place.', undefined, { icon: 'pin' });
      }
    } finally {
      setLocating(false);
    }
  }, []);

  // A person without a place on the map most likely wants the place they are at.
  const first = useRef(start === INDIA);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      locate(true);
    }
  }, [locate]);

  useEffect(() => {
    const turn = ++searched.current;
    const input = text.trim();
    if (input.length < 3) {
      setFound([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { latitude, longitude } = centre.current;
        const hits = await lookUp(login =>
          api.searchPlaces(login, { input, lat: latitude, lng: longitude, session: session.current }),
        );
        if (turn === searched.current) {
          setFound(hits);
        }
      } catch (error: any) {
        if (turn === searched.current) {
          setFound([]);
          setProblem(error.message);
        }
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [text, lookUp]);

  const choose = async (hit: Suggestion) => {
    Keyboard.dismiss();
    setText('');
    setFound([]);
    try {
      const { lat, lng } = await lookUp(login => api.pointOf(login, hit.id, session.current));
      session.current = newSession();
      goTo({ latitude: lat, longitude: lng });
    } catch (error: any) {
      setProblem(error.message);
    }
  };

  const title = place ? place.line : wide ? 'Where should we come?' : problem ? 'Address not found' : 'Finding the address…';
  const detail = place
    ? [place.city, place.pin].filter(Boolean).join(' - ')
    : wide ? 'Search, use your location, or zoom in to your place' : problem;

  return (
    <View style={s.root}>
      <StatusBar barStyle="dark-content" />
      <View style={s.map}>
        <MapView
          ref={map}
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFill}
          initialRegion={start}
          onRegionChangeComplete={look}
          onPress={() => Keyboard.dismiss()}
          userInterfaceStyle="light"
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
        />
        <View style={s.pin} pointerEvents="none">
          <Icon name="pin" size={46} color={colors.danger} />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Use my current location"
          disabled={locating}
          onPress={() => locate(false)}
          style={s.locate}
        >
          {locating
            ? <ActivityIndicator color={colors.brand} size={20} />
            : <Icon name="crosshairs" size={20} color={colors.brand} />}
          <Text style={s.locateText}>Use my current location</Text>
        </Pressable>
      </View>

      <View style={[s.top, { top: insets.top + 10 }]}>
        <View style={s.search}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={10}
            onPress={() => navigation.goBack()}
          >
            <Icon name="arrowLeft" size={22} color={colors.text} />
          </Pressable>
          <TextInput
            accessibilityLabel="Search a place"
            value={text}
            onChangeText={setText}
            placeholder="Search area, street or village"
            placeholderTextColor={colors.placeholder}
            style={s.input}
          />
          {text !== '' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear"
              hitSlop={10}
              onPress={() => setText('')}
            >
              <Icon name="closeCircle" size={20} color={colors.muted} />
            </Pressable>
          )}
        </View>
        {found.length > 0 && (
          <ScrollView style={s.list} keyboardShouldPersistTaps="handled">
            {found.map(hit => (
              <Pressable
                key={hit.id}
                accessibilityRole="button"
                accessibilityLabel={hit.title}
                onPress={() => choose(hit)}
                style={s.hit}
              >
                <Icon name="pinOutline" size={20} color={colors.accent} />
                <View style={s.flex}>
                  <Text style={s.hitTitle} numberOfLines={1}>{hit.title}</Text>
                  {!!hit.text && <Text style={s.hitText} numberOfLines={1}>{hit.text}</Text>}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>

      <View style={[s.card, { paddingBottom: insets.bottom + 14 }]}>
        <Text style={s.title} numberOfLines={2}>{title}</Text>
        {!!detail && <Text style={s.detail}>{detail}</Text>}
        <PrimaryButton
          label="Use this place"
          disabled={!place}
          style={s.gap}
          onPress={() => navigation.popTo('Addresses', { found: place })}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Saved addresses"
          onPress={() => navigation.popTo('Addresses')}
          style={s.saved}
        >
          <Text style={s.savedText}>
            {addresses.length ? `Saved addresses (${addresses.length})` : 'Type the address instead'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const shadow = { elevation: 4, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } };
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  map: { flex: 1 },
  // The tip of the pin, not its middle, is on the centre of the map.
  pin: { position: 'absolute', top: '50%', left: '50%', marginLeft: -23, marginTop: -42 },
  locate: {
    position: 'absolute', bottom: 14, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.white, ...shadow,
  },
  locateText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.brand },
  top: { position: 'absolute', left: 14, right: 14 },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 52, paddingHorizontal: 14, borderRadius: 16,
    backgroundColor: colors.white, ...shadow,
  },
  input: { flex: 1, height: 52, fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  list: { maxHeight: 290, marginTop: 8, borderRadius: 16, backgroundColor: colors.white, ...shadow },
  hit: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 },
  hitTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  hitText: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  card: {
    paddingHorizontal: 20, paddingTop: 18, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    backgroundColor: colors.white, ...shadow,
  },
  title: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 24, color: colors.text },
  detail: { marginTop: 2, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  gap: { marginTop: 14 },
  saved: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  savedText: { fontFamily: fonts.bold, fontSize: 14, color: colors.accent },
});
