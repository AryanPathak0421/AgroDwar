import type { PayTo, Profile, VendorState } from '../api';
import { Category, papersFor } from '../data/catalog';
import { DAYS, rupees } from '../data/format';
import { KIND } from '../data/jobs';

export type ProfilePart = 'details' | 'categories' | 'area' | 'papers' | 'bank';

/** What a new vendor starts with. */
const START = { radius: 10, days: DAYS.slice(0, 6), opens: '8 am', closes: '6 pm' };
/** The profile to change: with the kinds of work that were asked for last. */
export const profileToEdit = ({ profile, askedKinds }: VendorState): Profile => ({
  ...profile,
  ...(!profile.days.length && START),
  kinds: askedKinds.length ? askedKinds : profile.kinds,
});
export const missingPapers = (p: Profile) => papersFor(p.kinds).filter(x => !p.papers[x.id]);

function accountError({ account, ifsc }: { account: string; ifsc: string }): string {
  if (!/^\d{9,18}$/.test(account)) {
    return 'Account number has 9 to 18 digits.';
  }
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(ifsc)) {
    return 'That is a PAN number. The IFSC is in your passbook or on a cheque, such as ABCD0123456.';
  }
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) ? '' : 'IFSC has 11 letters and numbers, such as ABCD0123456. The fifth is a zero.';
}

/** The first thing wrong with a part of the profile, or ''. The server checks it all again. */
export function profileError(part: ProfilePart, p: Profile): string {
  switch (part) {
    case 'details':
      return p.ownerName.trim() && p.name.trim() ? '' : 'Fill your name and business name.';
    case 'categories':
      return p.kinds.length ? '' : 'Pick at least one kind of business.';
    case 'area':
      if (!p.address.trim() || !p.city.trim() || p.pin.length !== 6) {
        return 'Fill the address and city. PIN code has 6 digits.';
      }
      return p.days.length ? '' : 'Pick at least one working day.';
    case 'papers': {
      const missing = missingPapers(p)[0];
      return missing ? `Add a photo: ${missing.title}.` : '';
    }
    case 'bank':
      if (!p.holder.trim()) {
        return 'Fill the account holder name.';
      }
      if (accountError(p)) {
        return accountError(p);
      }
      return !p.gst || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(p.gst)
        ? ''
        : 'Check the GST number, or leave it empty.';
  }
}

/* ---------- Money ---------- */

/** The first thing wrong with where the money should go, or ''. */
export function payToError(p: PayTo): string {
  if (!p.holder.trim()) {
    return 'Fill the account holder name.';
  }
  if (!/^[6-9]\d{9}$/.test(p.mobile)) {
    return 'Mobile number has 10 digits.';
  }
  if (!p.account && !p.ifsc && !p.upi) {
    return 'Fill a bank account or a UPI ID.';
  }
  if (p.account || p.ifsc) {
    const error = accountError(p);
    if (error) {
      return error;
    }
  }
  return !p.upi || /^[\w.-]{2,60}@[a-zA-Z][a-zA-Z0-9.]{1,30}$/.test(p.upi) ? '' : 'UPI ID looks like name@bank.';
}
/** "account ending 1234 or name@bank" */
export const placeOf = ({ account, upi }: { account: string; upi: string }) =>
  [account && `account ending ${account.slice(-4)}`, upi].filter(Boolean).join(' or ');

export type Report = { jobs: number; gross: number; commission: number; net: number };
/** Finished jobs since `from`, for one kind of business or all of them. */
export function reportOf({ finished }: Pick<VendorState, 'finished'>, from: number, category?: Category): Report {
  const list = finished.filter(f => f.at >= from && (!category || KIND[f.kind].category === category));
  const gross = list.reduce((n, f) => n + f.gross, 0);
  const commission = list.reduce((n, f) => n + f.commission, 0);
  return { jobs: list.length, gross, commission, net: gross - commission };
}

export const withdrawError = ({ minWithdrawal, money }: VendorState, amount: number) =>
  money.blocked
    ? `Pay your commission of ${rupees(money.owed)} to the office first.`
    : amount < minWithdrawal
    ? `Withdraw ${rupees(minWithdrawal)} or more.`
    : amount > money.available
    ? `You can withdraw up to ${rupees(money.available)} now.`
    : '';
