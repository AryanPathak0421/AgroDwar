import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Dialog } from '../components/Dialog';
import { api, paperSource, PayTo } from '../api';
import { askPhoto, Line } from '../components/parts';
import PrimaryButton from '../components/PrimaryButton';
import { Card, EmptyState, Facts, Field, IconTile, LinkRow, Note, Screen, SectionTitle, Segmented, Tag } from '../components/ui';
import { categoryOf } from '../data/catalog';
import { dateLabel, digits, rupees } from '../data/format';
import { useVendor } from '../state/AppState';
import { payToError, placeOf, reportOf, withdrawError } from '../state/logic';
import { colors, fonts } from '../theme';

const ASKED = {
  pending: { label: 'Requested', tone: 'gold' },
  approved: { label: 'Approved', tone: 'green' },
  paid: { label: 'Paid', tone: 'green' },
  rejected: { label: 'Refused', tone: 'red' },
} as const;
const signed = (n: number) => `${n > 0 ? '+' : ''}${rupees(n)}`;

export function WalletScreen() {
  const navigation = useNavigation<any>();
  const { state } = useVendor();
  const { money } = state;
  const [side, setSide] = useState('Wallet');
  const wallet = side === 'Wallet';
  const list = state.ledger.filter(e => (wallet ? e.wallet : e.owed) !== 0);
  const asked = state.withdrawals.filter(w => w.status !== 'paid').slice(0, 5);
  return (
    <Screen title="Wallet" back={false}>
      <Card style={s.balance}>
        <Text style={s.balanceLabel}>In your wallet</Text>
        <Text style={s.balanceValue}>{rupees(money.wallet)}</Text>
        <Text style={s.balanceLabel}>The office pays this to you</Text>
      </Card>
      <View style={s.gap}>
        <Facts
          rows={[
            ['You can withdraw now', rupees(money.available)],
            ...(money.waiting > 0 ? [['Customers have not paid yet', rupees(money.waiting)] as [string, string]] : []),
            ...(money.requested > 0 ? [['Payout requested', rupees(money.requested)] as [string, string]] : []),
            ...(money.owed > 0 ? [['Commission you owe', rupees(money.owed)] as [string, string]] : []),
          ]}
        />
      </View>
      {money.owed > 0 && (
        <Note
          text={
            money.blocked
              ? `Commission of cash jobs. More than ${rupees(state.maxOwed)} is open, so pay it to the office before you withdraw.`
              : 'Commission of jobs that were paid to you in cash. Pay it to the office, or the office takes it from your wallet.'
          }
        />
      )}
      <PrimaryButton label="Withdraw" style={s.gap} disabled={money.available <= 0} onPress={() => navigation.navigate('Withdraw')} />

      {asked.length > 0 && (
        <>
          <SectionTitle icon="bank" tone="blue" title="Payout requests" />
          <Card>
            {asked.map(w => (
              <Line
                key={w.id}
                title={w.status === 'rejected' ? `Refused: ${w.reason}` : `To ${placeOf(w)}`}
                text={dateLabel(w.at)}
                end={
                  <View style={s.end}>
                    <Text style={[s.amount, w.status === 'rejected' && s.refused]}>{rupees(w.amount)}</Text>
                    <Tag {...ASKED[w.status]} />
                  </View>
                }
              />
            ))}
          </Card>
        </>
      )}

      <SectionTitle icon="receipt" tone="purple" title="Transactions" />
      <Segmented options={['Wallet', 'Commission owed']} value={side} onChange={setSide} />
      <Card style={s.gap}>
        {list.length === 0 && <Text style={s.text}>Nothing here yet.</Text>}
        {list.map(e => {
          const amount = wallet ? e.wallet : e.owed;
          return (
            <Line
              key={e.id}
              title={[e.text, e.bookingId].filter(Boolean).join(', ')}
              text={dateLabel(e.at)}
              end={
                <View style={s.end}>
                  <Text style={[s.amount, wallet && amount > 0 && s.plus]}>{signed(amount)}</Text>
                  <Text style={s.after}>{rupees(wallet ? e.walletAfter : e.owedAfter)} left</Text>
                </View>
              }
            />
          );
        })}
      </Card>
    </Screen>
  );
}

/** The amount, and where it should go: a bank account, a UPI ID or both. */
export function WithdrawScreen() {
  const navigation = useNavigation<any>();
  const { state, token, run, busy, sendPhoto } = useVendor();
  const [amount, setAmount] = useState('');
  const [to, setTo] = useState(state.payTo);
  /** The QR code as chosen now, until the server has saved it. */
  const [chosen, setChosen] = useState('');
  const set = (change: Partial<PayTo>) => setTo(old => ({ ...old, ...change }));
  const pickQr = async (uri: string) => {
    const qr = await sendPhoto(uri, true);
    if (qr) {
      setChosen(uri);
      set({ qr });
    }
  };
  const send = async () => {
    const error = withdrawError(state, Number(amount)) || payToError(to);
    if (error) {
      Dialog.alert('Please check', error);
    } else if (await run(api.withdraw(Number(amount), to))) {
      navigation.goBack();
    }
  };
  return (
    <Screen title="Withdraw" footer={<PrimaryButton label="Ask for the payout" disabled={busy} onPress={send} />}>
      <Card>
        <Field label="Amount (₹)" placeholder={String(state.minWithdrawal)} keyboardType="number-pad" maxLength={7} value={amount} onChangeText={v => setAmount(digits(v))} />
      </Card>
      <Note text={`From ${rupees(state.minWithdrawal)} to ${rupees(state.money.available)}.`} />
      <SectionTitle icon="account" tone="blue" title="Who gets it" />
      <Card>
        <Field label="Account holder name" placeholder="As in the passbook" value={to.holder} onChangeText={holder => set({ holder })} />
        <Field label="Mobile number" placeholder="10 digits" keyboardType="number-pad" maxLength={10} value={to.mobile} onChangeText={v => set({ mobile: digits(v) })} />
      </Card>
      <SectionTitle icon="bank" tone="purple" title="Bank account" />
      <Card>
        <Field label="Account number" placeholder="9 to 18 digits" keyboardType="number-pad" maxLength={18} value={to.account} onChangeText={v => set({ account: digits(v) })} />
        <Field label="IFSC" placeholder="ABCD0123456" autoCapitalize="characters" maxLength={11} value={to.ifsc} onChangeText={v => set({ ifsc: v.trim().toUpperCase() })} />
      </Card>
      <SectionTitle icon="rupee" tone="green" title="UPI" />
      <Card>
        <Field label="UPI ID" placeholder="name@bank" autoCapitalize="none" autoCorrect={false} maxLength={90} value={to.upi} onChangeText={v => set({ upi: v.trim() })} />
        {to.qr !== '' && <Image source={chosen ? { uri: chosen } : paperSource(token, to.qr)} style={s.qr} resizeMode="contain" />}
        <PrimaryButton variant="outline" icon="image" label={to.qr ? 'Change QR code' : 'Add QR code'} style={s.gap} disabled={busy} onPress={() => askPhoto(pickQr)} />
      </Card>
      <Note text="Fill the bank account, the UPI ID or both. The office checks it and sends the money. Only the office can see this." />
    </Screen>
  );
}

const periods: Record<string, number> = { '7 days': 7, '30 days': 30, 'All time': 0 };

export function ReportScreen() {
  const { state } = useVendor();
  const [period, setPeriod] = useState('30 days');
  const [now] = useState(Date.now);
  const from = periods[period] ? now - periods[period] * 24 * 60 * 60 * 1000 : 0;
  const rows = (r: ReturnType<typeof reportOf>): [string, string][] => [
    ['Finished jobs', String(r.jobs)],
    ['Sales', rupees(r.gross)],
    ['Commission', rupees(-r.commission)],
    ['You earned', rupees(r.net)],
  ];
  return (
    <Screen title="Sales report">
      <Segmented options={Object.keys(periods)} value={period} onChange={setPeriod} />
      <SectionTitle icon="rupee" tone="green" title="Everything" />
      <Facts rows={rows(reportOf(state, from))} />
      {state.profile.kinds.map(c => (
        <View key={c}>
          <SectionTitle icon={categoryOf(c).icon} tone={categoryOf(c).tone} title={categoryOf(c).title} />
          <Facts rows={rows(reportOf(state, from, c))} />
        </View>
      ))}
      <Note text="Includes cash that customers paid to you directly." />
    </Screen>
  );
}

export function NoticesScreen() {
  const navigation = useNavigation<any>();
  const { state, run } = useVendor();
  const { unseen } = state;
  useEffect(() => {
    if (unseen) {
      run(api.readNotices());
    }
  }, [unseen, run]);
  return (
    <Screen title="Notifications">
      {state.notices.length === 0 && <EmptyState icon="bellOutline" tone="yellow" title="No notifications" text="News about requests, payouts and from the office will show here." />}
      {state.notices.map(n => (
        <Card key={n.id} style={s.notice}>
          {n.bookingId ? (
            <LinkRow icon="bell" tone="green" title={n.text} text={dateLabel(n.at)} onPress={() => navigation.navigate('Job', { id: n.bookingId })} />
          ) : n.title ? (
            <View style={s.news}>
              <IconTile icon="bell" tone="yellow" size={42} />
              <View style={s.flex}>
                <Text style={s.newsTitle}>{n.title}</Text>
                <Text style={s.text}>{n.text}</Text>
                <Text style={s.newsDate}>{dateLabel(n.at)}</Text>
              </View>
            </View>
          ) : (
            <Line title={n.text} text={dateLabel(n.at)} />
          )}
        </Card>
      ))}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  gap: { marginTop: 14 },
  notice: { marginBottom: 10 },
  news: { flexDirection: 'row', gap: 12 },
  newsTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.text },
  newsDate: { marginTop: 4, fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: colors.muted },
  balance: { backgroundColor: colors.brand },
  balanceLabel: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 20, color: 'rgba(255,255,255,0.85)' },
  balanceValue: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 42, color: colors.white },
  text: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 20, color: colors.muted },
  end: { alignItems: 'flex-end', gap: 3 },
  amount: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 21, color: colors.text },
  after: { fontFamily: fonts.regular, fontSize: 11.5, lineHeight: 17, color: colors.muted },
  qr: { marginTop: 14, alignSelf: 'center', width: 180, height: 180 },
  plus: { color: colors.accent },
  refused: { textDecorationLine: 'line-through', color: colors.muted },
});
