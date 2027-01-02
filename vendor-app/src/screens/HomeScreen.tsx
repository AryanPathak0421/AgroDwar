import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Icon from '../components/Icon';
import { JobCard, Stat } from '../components/parts';
import { Card, Note, Screen, SectionTitle } from '../components/ui';
import { rupees } from '../data/format';
import { isActive, isDone, isNew, KIND } from '../data/jobs';
import { categoryOf } from '../data/catalog';
import { api } from '../api';
import { useVendor } from '../state/AppState';
import { colors, fonts } from '../theme';

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const { state, run, busy, offline } = useVendor();
  const { jobs, online, profile, money, unseen: news } = state;
  const fresh = jobs.filter(isNew);
  const running = jobs.filter(isActive);
  const openJobs = (tab: string) => () => navigation.navigate('Jobs', { tab });

  return (
    <Screen
      title={profile.name}
      back={false}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Notifications, ${news} new`}
          onPress={() => navigation.navigate('Notices')}
          style={s.bell}
        >
          <Icon name="bell" size={23} color={colors.dark} />
          {news > 0 && <View style={s.badge}><Text style={s.badgeText}>{news}</Text></View>}
        </Pressable>
      }
    >
      {offline && <View style={s.notice}><Note text="No connection to the server. This is what was loaded last." /></View>}
      <Card style={[s.online, online && s.onlineOn]}>
        <View style={s.flex}>
          <Text style={[s.onlineTitle, online && s.white]}>{online ? 'You are online' : 'You are offline'}</Text>
          <Text style={[s.onlineText, online && s.white]}>
            {online ? 'New requests will come to you.' : 'Go online to get new requests.'}
          </Text>
        </View>
        <Switch
          accessibilityLabel="Online"
          value={online}
          disabled={busy}
          onValueChange={v => { run(api.setOnline(v)); }}
          trackColor={{ true: colors.lime, false: colors.dot }}
          thumbColor={colors.white}
        />
      </Card>

      <View style={s.stats}>
        <Stat icon="rupee" tone="green" value={rupees(money.earned)} label="Total earnings" onPress={() => navigation.navigate('Report')} />
        <Stat icon="bank" tone="purple" value={rupees(money.balance)} label="Wallet balance" onPress={() => navigation.navigate('Wallet')} />
        <Stat icon="clock" tone="yellow" value={String(running.length)} label="Running jobs" onPress={openJobs('Running')} />
        <Stat icon="checkCircle" tone="blue" value={String(jobs.filter(isDone).length)} label="Completed" onPress={openJobs('Done')} />
      </View>

      <SectionTitle icon="list" tone="green" title="Requests by business" />
      <Card>
        {profile.kinds.map(c => {
          const mine = jobs.filter(j => KIND[j.kind].category === c);
          return (
            <View key={c} style={s.row}>
              <Text style={s.rowTitle}>{categoryOf(c).title}</Text>
              <Text style={s.rowText}>{mine.filter(isNew).length} new, {mine.filter(isActive).length} running</Text>
            </View>
          );
        })}
      </Card>

      <SectionTitle icon="bell" tone="red" title="New requests" />
      {fresh.length === 0 && <Text style={s.empty}>{online ? 'No new requests right now.' : 'You are offline.'}</Text>}
      {fresh.slice(0, 3).map(j => (
        <JobCard key={j.id} job={j} onPress={() => navigation.navigate('Job', { id: j.id })} />
      ))}
      {online && fresh.length === 0 && !state.items.some(x => x.live) && (
        <Note text="Add what you offer in Listings. Requests come after the office approves it." />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  notice: { marginBottom: 12 },
  white: { color: colors.white },
  bell: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 10, color: colors.white },
  online: { flexDirection: 'row', alignItems: 'center' },
  onlineOn: { backgroundColor: colors.brand },
  onlineTitle: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 25, color: colors.dark },
  onlineText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted },
  stats: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row: { paddingVertical: 7, flexDirection: 'row', justifyContent: 'space-between' },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 21, color: colors.text },
  rowText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 21, color: colors.muted },
  empty: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted },
});
