import React, { useState } from 'react';
import { Image, ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import Video, { ViewType } from 'react-native-video';
import { colors, fonts } from '../theme';
import Icon from './Icon';

type Banner = {
  id: string; name: string; text: string; button: string; link: string; photo?: ImageSourcePropType;
};

/** One banner fills the width; more can be swiped. */
export default function HomeBanners({ banners, onOpen }: { banners: Banner[]; onOpen: (link: string) => void }) {
  const { width } = useWindowDimensions();
  return (
    <ScrollView
      horizontal
      pagingEnabled
      scrollEnabled={banners.length > 1}
      showsHorizontalScrollIndicator={false}
    >
      {banners.map(b => (
        <View key={b.id} style={{ width }}>
          <HomeBanner banner={b} onPress={() => onOpen(b.link)} />
        </View>
      ))}
    </ScrollView>
  );
}

/**
 * Without a photo of its own it shows the silent looping video; the photo below the video
 * shows until it is ready, or if it fails.
 */
function HomeBanner({ banner, onPress }: { banner: Banner; onPress: () => void }) {
  const focused = useIsFocused();
  const [ready, setReady] = useState(false);
  // The last word is lime.
  const [, start, last] = /^([\s\S]*?)(\S+)\s*$/.exec(banner.name) ?? ['', '', ''];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={banner.button}
      onPress={onPress}
      style={s.banner}
    >
      <Image source={banner.photo ?? require('../assets/photos/banner.jpg')} style={s.fill} resizeMode="cover" />
      {!banner.photo && <View pointerEvents="none" style={[s.fill, !ready && s.hidden]}>
        <Video
          source={require('../assets/video/banner.mp4')}
          style={s.video}
          resizeMode="cover"
          // A texture view is clipped by the rounded corners; a surface view is not.
          viewType={ViewType.TEXTURE}
          repeat
          muted
          // Music from other apps keeps playing, and the screen can still turn off.
          disableFocus
          preventsDisplaySleepDuringVideoPlayback={false}
          paused={!focused}
          onReadyForDisplay={() => setReady(true)}
          onError={() => setReady(false)}
        />
      </View>}
      <Image source={require('../assets/photos/fade.png')} style={s.fill} resizeMode="stretch" />
      <Text style={s.title} numberOfLines={3}>
        {start}
        <Text style={s.lime}>{last}</Text>
      </Text>
      <Text style={s.text} numberOfLines={1}>{banner.text}</Text>
      <View style={s.button}>
        <Text style={s.buttonText}>{banner.button}</Text>
        <Icon name="arrowRight" size={14} color={colors.dark} style={s.arrow} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: {
    height: 154,
    marginHorizontal: 10,
    paddingHorizontal: 17.5,
    paddingTop: 17,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#03180A',
  },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, width: undefined, height: undefined },
  hidden: { opacity: 0 },
  video: { width: '100%', height: '100%' },
  title: { fontFamily: fonts.bold, fontSize: 19.5, lineHeight: 23, color: colors.white },
  lime: { color: colors.lime },
  text: { marginTop: 3, fontFamily: fonts.medium, fontSize: 11.5, lineHeight: 18, color: colors.white },
  button: {
    alignSelf: 'flex-start',
    height: 25,
    marginTop: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
  },
  buttonText: { fontFamily: fonts.bold, fontSize: 11, color: colors.dark },
  arrow: { marginLeft: 3 },
});
