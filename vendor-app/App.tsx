import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DialogHost } from './src/components/Dialog';
import Icon, { IconName } from './src/components/Icon';
import { isNew } from './src/data/jobs';
import type { RootStackParamList } from './src/navigation/types';
import HomeScreen from './src/screens/HomeScreen';
import { JobScreen, JobsScreen, QuoteScreen } from './src/screens/JobScreens';
import { ListingFormScreen, ListingsScreen } from './src/screens/ListingScreens';
import LoginScreen from './src/screens/LoginScreen';
import OtpScreen from './src/screens/OtpScreen';
import { AccountScreen, EditProfileScreen, RegisterScreen, ReviewScreen } from './src/screens/ProfileScreens';
import { NoticesScreen, ReportScreen, WalletScreen, WithdrawScreen } from './src/screens/WalletScreens';
import { AppStateProvider, useApp, useVendor } from './src/state/AppState';
import { load, Saved } from './src/state/storage';
import { colors, fonts } from './src/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();

const tabIcons: Record<string, IconName> = {
  Home: 'home',
  Jobs: 'calendarCheck',
  Listings: 'storefront',
  Wallet: 'rupee',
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
  tabBarLabelStyle: styles.tabLabel,
  tabBarIcon: ({ focused }: { focused: boolean }) => <TabIcon name={route.name} focused={focused} />,
});

function Tabs() {
  const { state } = useVendor();
  // Keeps the tabs above the buttons of the phone.
  const { bottom } = useSafeAreaInsets();
  const tabBarStyle = [styles.tabBar, { height: 68 + bottom, paddingBottom: bottom }];
  const waiting = state.jobs.filter(isNew).length;
  return (
    <Tab.Navigator screenOptions={props => ({ ...tabOptions(props), tabBarStyle })}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Jobs" component={JobsScreen} options={{ tabBarBadge: waiting || undefined }} />
      <Tab.Screen name="Listings" component={ListingsScreen} />
      <Tab.Screen name="Wallet" component={WalletScreen} />
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}

/** The vendor only ever has the pages that fit how far the account is. */
function Pages() {
  const { login } = useApp();
  const status = login?.state.status;
  // A draft is a registration that is being filled, also one that is changed after it was sent.
  const filling = !!login && status !== 'approved' && status !== 'suspended' && (status === 'registering' || !!login.draft);
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!login && (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Otp" component={OtpScreen} />
        </>
      )}
      {filling && <Stack.Screen name="Register" component={RegisterScreen} />}
      {login && !filling && status !== 'approved' && <Stack.Screen name="Review" component={ReviewScreen} />}
      {status === 'approved' && (
        <>
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="Job" component={JobScreen} />
          <Stack.Screen name="Quote" component={QuoteScreen} />
          <Stack.Screen name="ListingForm" component={ListingFormScreen} />
          <Stack.Screen name="Report" component={ReportScreen} />
          <Stack.Screen name="Withdraw" component={WithdrawScreen} />
          <Stack.Screen name="Notices" component={NoticesScreen} />
          <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  const [saved, setSaved] = useState<Saved | null | undefined>();
  useEffect(() => {
    load().then(setSaved);
  }, []);
  if (saved === undefined) {
    return <View style={styles.loading} />;
  }
  return (
    <SafeAreaProvider>
      <AppStateProvider saved={saved}>
        <NavigationContainer>
          <Pages />
        </NavigationContainer>
        <DialogHost />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.bg },
  tabBar: { paddingTop: 7, borderTopColor: colors.line, backgroundColor: colors.white },
  tabLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  tabIcon: { width: 54, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabIconOn: { backgroundColor: colors.brand },
});
