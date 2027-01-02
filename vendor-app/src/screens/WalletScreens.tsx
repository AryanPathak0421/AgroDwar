import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Dialog } from '../components/Dialog';
import { api } from '../api';
import { Line } from '../components/parts';
import PrimaryButton from '../components/PrimaryButton';
import { Card, EmptyState, Facts, Field, IconTile, LinkRow, Note, Screen, SectionTitle, Segmented, Tag } from '../components/ui';
import { categoryOf } from '../data/catalog';
import { dateLabel, digits, rupees } from '../data/format';
import { useVendor } from '../state/AppState';
import { entriesOf, Entry, reportOf, withdrawError } from '../state/logic';
import { colors, fonts } from '../theme';

const filters: Record<string, (e: Entry) => boolean> = {
  All: () => true,
  Earnings: e => e.type === 'earning',
  Payouts: e => e.type === 'payout',
};

export function WalletScreen() {
  const { state, run, busy } = useVendor();
  const { money, profile } = state;
  const [amount, setAmount] = useState('');
  const [filter, setFilter] = useState('All');
  const list = entriesOf(state).filter(filters[filter]);
  const withdraw = async () => {
    const error = withdrawError(state, Number(amount));
    if (error) {
      Dialog.alert('Please check', error);
    } else if (await run(api.withdraw(Number(amount)))) {
      setAmount('');
    }
  };
  return (
    <Screen title="Wallet" back={false}>
      <Card style={s.balance}>
        <Text style={s.balanceLabel}>{money.balance < 0 ? 'You owe the office' : 'Balance'}</Text>
        <Text style={s.balanceValue}>{rupees(Math.abs(money.balance))}</Text>
        {profile.account !== '' && <Text style={s.balanceLabel}>Bank account ending {profile.account.slice(-4)}</Text>}
      </Card>
      <View style={s.gap}>
        <Facts
          rows={[
            ['You can withdraw now', rupees(money.available)],
            ...(money.waiting > 0 ? [['Customers have not paid yet', rupees(money.waiting)] as [string, string]] : []),
            ...(money.requested > 0 ? [['Payout requested', rupees(money.requested)] as [string, string]] : []),
          ]}
        />
      </View>
      {money.balance < 0 && <Note text="This is the commission of jobs that were paid to you in cash. It is taken from your next earnings." />}
      <Card style={s.gap}>
        <Field label="Amount (₹)" placeholder={String(state.minWithdrawal)} keyboardType="number-pad" maxLength={7} value={amount} onChangeText={v => setAmount(digits(v))} />
        <PrimaryButton label="Withdraw" style={s.gap} disabled={busy} onPress={withdraw} />
      </Card>
      <Note text="The office sends the money to your bank account after it has checked your request." />

      <SectionTitle icon="receipt" tone="purple" title="Transactions" />
      <Segmented options={Object.keys(filters)} value={filter} onChange={setFilter} />
      <Card style={s.gap}>
        {list.length === 0 && <Text style={s.text}>Nothing here yet.</Text>}
        {list.map(e => (
          <View key={e.key}>
            <Line
              title={e.label}
              text={dateLabel(e.at)}
              end={
                <View style={s.end}>
                  <Text style={[s.amount, e.amount > 0 && s.plus, e.tag === 'Refused' && s.refused]}>{e.amount > 0 ? '+' : ''}{rupees(e.amount)}</Text>
                  {e.tag && <Tag label={e.tag} tone={e.tag === 'Refused' ? 'red' : 'gold'} />}
                </View>
              }
            />
          </View>
        ))}
      </Card>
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
  plus: { color: colors.accent },
  refused: { textDecorationLine: 'line-through', color: colors.muted },
});
