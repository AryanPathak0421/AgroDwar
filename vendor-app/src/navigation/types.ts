import type { Category } from '../data/catalog';
import type { ProfilePart } from '../state/logic';

export type RootStackParamList = {
  Login: undefined;
  Otp: { mobile: string };
  Register: undefined;
  Review: undefined;
  Tabs: { screen: 'Home' | 'Jobs' | 'Listings' | 'Wallet' | 'Account' } | undefined;
  Job: { id: string };
  Quote: { id: string };
  ListingForm: { category: Category; id?: string };
  Report: undefined;
  Notices: undefined;
  EditProfile: { part: ProfilePart; kinds?: Category[] };
};
