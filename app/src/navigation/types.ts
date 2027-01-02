import type { Topic } from '../data/bookings';
import type { FoundPlace } from '../maps';

export type RootStackParamList = {
  Welcome: undefined;
  Login: undefined;
  Otp: { mobile: string };
  About: undefined;
  Tabs: { screen: 'Home' | 'Shop' | 'Bookings' | 'Account' } | undefined;
  Services: undefined;
  Service: { id: string };
  BookService: { id: string };
  Product: { id: string };
  Cart: undefined;
  Checkout: { buyNow?: string } | undefined;
  Amc: undefined;
  Rental: undefined;
  Machine: { id: string };
  Drone: undefined;
  Business: undefined;
  Done: { id: string; pay?: boolean };
  Booking: { id: string };
  Request: { topic: Topic; bookingId?: string };
  Payments: undefined;
  Updates: undefined;
  Wishlist: undefined;
  /** `found` is a place chosen on the map, for a new address. */
  Addresses: { found?: FoundPlace } | undefined;
  Map: undefined;
  Help: undefined;
  Credits: undefined;
  EditProfile: undefined;
};
