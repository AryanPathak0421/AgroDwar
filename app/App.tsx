import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Dialog, DialogHost } from './src/components/Dialog';
import Icon, { IconName } from './src/components/Icon';
import type { RootStackParamList } from './src/navigation/types';
import AboutScreen from './src/screens/AboutScreen';
import {
  AccountScreen,
  AddressesScreen,
  BookingsScreen,
  CreditsScreen,
  EditProfileScreen,
  HelpScreen,
  PaymentsScreen,
  UpdatesScreen,
} from './src/screens/AccountScreens';
import {
  AmcScreen,
  BusinessScreen,
  DroneScreen,
  MachineScreen,
  RentalScreen,
} from './src/screens/BookingScreens';
import HomeScreen from './src/screens/HomeScreen';
import MapScreen from './src/screens/MapScreen';
import LoginScreen from './src/screens/LoginScreen';
import OtpScreen from './src/screens/OtpScreen';
import { BookServiceScreen, ServiceScreen, ServicesScreen } from './src/screens/ServiceScreens';
import {
  CartScreen,
  CheckoutScreen,
  ProductScreen,
  ShopScreen,
  WishlistScreen,
} from './src/screens/ShopScreens';
import { BookingScreen, DoneScreen, RequestScreen } from './src/screens/TrackingScreens';
import WelcomeScreen from './src/screens/WelcomeScreen';
import { AppStateProvider } from './src/state/AppState';
import { CatalogProvider } from './src/state/Catalog';
import { loadCatalog, loadState, SavedState } from './src/state/storage';
import type { CatalogData } from './src/api';
import { setMaps } from './src/maps';
import { colors, fonts } from './src/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const navigation = createNavigationContainerRef<RootStackParamList>();

function askToLogIn() {
  if (navigation.isReady()) {
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  }
  Dialog.alert('Please log in again', 'Your login has ended.', undefined, { icon: 'accountCircle', tone: 'blue' });
}

const tabIcons: Record<string, IconName> = {
  Home: 'home',
  Shop: 'storefront',
  Bookings: 'calendarCheck',
  Account: 'accountCircle',
};

function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  return (
    <View style={[styles.tabIcon, focused && styles.tabIconOn]}>
      <Icon name={tabIcons[name]} size={21} color={focused ? colors.white : colors.muted} />
    </View>
  );
}

const tabOptions = ({ route }: { route: { name: string } }) => ({
  headerShown: false,
  tabBarActiveTintColor: colors.brand,
  tabBarInactiveTintColor: colors.muted,
  // Also when the phone is turned; beside the icon it would hide behind the pill.
  tabBarLabelPosition: 'below-icon' as const,
  tabBarLabelStyle: styles.tabLabel,
  tabBarStyle: styles.tabBar,
  tabBarIcon: ({ focused }: { focused: boolean }) => (
    <TabIcon name={route.name} focused={focused} />
  ),
});

function Tabs() {
  return (
    <Tab.Navigator screenOptions={tabOptions}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
      <Tab.Screen name="Bookings" component={BookingsScreen} />
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}

/** `maps` is given by MainActivity. */
export default function App({ maps }: { maps?: boolean }) {
  setMaps(maps);
  const [saved, setSaved] = useState<{ state: SavedState; catalog: CatalogData } | null>(null);
  useEffect(() => {
    Promise.all([loadState(), loadCatalog()]).then(([state, catalog]) =>
      setSaved({ state, catalog }),
    );
  }, []);
  if (!saved) {
    // A moment at most; the same colour as the splash screen.
    return <View style={styles.loading} />;
  }
  return (
    <SafeAreaProvider>
      <CatalogProvider saved={saved.catalog}>
        <AppStateProvider saved={saved.state} onLoginEnded={askToLogIn}>
          <NavigationContainer ref={navigation}>
            <Stack.Navigator
              initialRouteName={saved.state.loggedIn ? 'Tabs' : 'Welcome'}
              screenOptions={{ headerShown: false }}
            >
              <Stack.Screen name="Welcome" component={WelcomeScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Otp" component={OtpScreen} />
              <Stack.Screen name="About" component={AboutScreen} />
              <Stack.Screen name="Tabs" component={Tabs} />
              <Stack.Screen name="Services" component={ServicesScreen} />
              <Stack.Screen name="Service" component={ServiceScreen} />
              <Stack.Screen name="BookService" component={BookServiceScreen} />
              <Stack.Screen name="Product" component={ProductScreen} />
              <Stack.Screen name="Cart" component={CartScreen} />
              <Stack.Screen name="Checkout" component={CheckoutScreen} />
              <Stack.Screen name="Amc" component={AmcScreen} />
              <Stack.Screen name="Rental" component={RentalScreen} />
              <Stack.Screen name="Machine" component={MachineScreen} />
              <Stack.Screen name="Drone" component={DroneScreen} />
              <Stack.Screen name="Business" component={BusinessScreen} />
              <Stack.Screen name="Done" component={DoneScreen} />
              <Stack.Screen name="Booking" component={BookingScreen} />
              <Stack.Screen name="Request" component={RequestScreen} />
              <Stack.Screen name="Payments" component={PaymentsScreen} />
              <Stack.Screen name="Updates" component={UpdatesScreen} />
              <Stack.Screen name="Wishlist" component={WishlistScreen} />
              <Stack.Screen name="Addresses" component={AddressesScreen} />
              <Stack.Screen name="Map" component={MapScreen} />
              <Stack.Screen name="Help" component={HelpScreen} />
              <Stack.Screen name="Credits" component={CreditsScreen} />
              <Stack.Screen name="EditProfile" component={EditProfileScreen} />
            </Stack.Navigator>
          </NavigationContainer>
          <DialogHost />
        </AppStateProvider>
      </CatalogProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.white },
  tabBar: { height: 80, paddingTop: 7, borderTopColor: colors.line, backgroundColor: colors.white },
  tabLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  tabIcon: { width: 54, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabIconOn: { backgroundColor: colors.brand },
});
