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
  /** `own`: a service that is not on the list of the office. */
  ListingForm: { category: Category; id?: string; own?: boolean };
  Report: undefined;
  Notices: undefined;
  Withdraw: undefined;
  EditProfile: { part: ProfilePart; kinds?: Category[] };
};
