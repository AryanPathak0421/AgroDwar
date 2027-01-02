import type { Profile, VendorState } from '../api';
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
      if (!/^\d{9,18}$/.test(p.account)) {
        return 'Account number has 9 to 18 digits.';
      }
      if (/^[A-Z]{5}\d{4}[A-Z]$/.test(p.ifsc)) {
        return 'That is a PAN number. The IFSC is in your passbook or on a cheque, such as ABCD0123456.';
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(p.ifsc)) {
        return 'IFSC has 11 letters and numbers, such as ABCD0123456. The fifth is a zero.';
      }
      return !p.gst || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(p.gst)
        ? ''
        : 'Check the GST number, or leave it empty.';
  }
}

/* ---------- Money ---------- */

export type Entry = {
  key: string;
  at: number;
  label: string;
  amount: number;
  type: 'earning' | 'payout' | 'cash' | 'payin';
  /** Payouts that were asked for and not paid: they do not change the balance. */
  tag?: 'Requested' | 'Refused';
};
/** Everything that makes up the balance, newest first. */
export function entriesOf({ finished, payments, withdrawals }: VendorState): Entry[] {
  const list: Entry[] = [
    ...finished.map(f => ({
      key: `job${f.id}`, at: f.at, label: `${f.title}, ${f.id}`, amount: f.gross - f.commission, type: 'earning' as const,
    })),
    ...payments.map(p => ({
      key: `pay${p.id}`,
      at: p.at,
      amount: p.kind === 'payin' ? p.amount : -p.amount,
      ...(p.kind === 'received'
        ? { label: `Cash you took, ${p.bookingId}`, type: 'cash' as const }
        : p.kind === 'payin'
        ? { label: 'You paid the office', type: 'payin' as const }
        : { label: ['Paid to you', p.method, p.note].filter(Boolean).join(', '), type: 'payout' as const }),
    })),
    ...withdrawals.filter(w => w.status !== 'paid').map(w => ({
      key: `ask${w.id}`,
      at: w.at,
      label: w.status === 'rejected' ? `Payout refused: ${w.reason}` : `To bank account ending ${w.account}`,
      amount: -w.amount,
      type: 'payout' as const,
      tag: w.status === 'rejected' ? ('Refused' as const) : ('Requested' as const),
    })),
  ];
  return list.sort((a, b) => b.at - a.at);
}

export type Report = { jobs: number; gross: number; commission: number; net: number };
/** Finished jobs since `from`, for one kind of business or all of them. */
export function reportOf({ finished }: Pick<VendorState, 'finished'>, from: number, category?: Category): Report {
  const list = finished.filter(f => f.at >= from && (!category || KIND[f.kind].category === category));
  const gross = list.reduce((n, f) => n + f.gross, 0);
  const commission = list.reduce((n, f) => n + f.commission, 0);
  return { jobs: list.length, gross, commission, net: gross - commission };
}

export const withdrawError = ({ minWithdrawal, money }: VendorState, amount: number) =>
  amount < minWithdrawal
    ? `Withdraw ${rupees(minWithdrawal)} or more.`
    : amount > money.available
    ? `You can withdraw up to ${rupees(money.available)} now.`
    : '';
