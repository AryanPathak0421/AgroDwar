import type { ImageSourcePropType } from 'react-native';
import { API_URL } from '../api';

/** Catalog photos that come with the app, by the name the server uses. */
const own: Record<string, ImageSourcePropType> = {
  'e1.jpg': require('../assets/photos/e1.jpg'),
  'e2.jpg': require('../assets/photos/e2.jpg'),
  'e3.jpg': require('../assets/photos/e3.jpg'),
  'e4.jpg': require('../assets/photos/e4.jpg'),
  'e5.jpg': require('../assets/photos/e5.jpg'),
  'p1.jpg': require('../assets/photos/p1.jpg'),
  'p2.jpg': require('../assets/photos/p2.jpg'),
  'p3.jpg': require('../assets/photos/p3.jpg'),
  'p4.jpg': require('../assets/photos/p4.jpg'),
  'p5.jpg': require('../assets/photos/p5.jpg'),
  'p6.jpg': require('../assets/photos/p6.jpg'),
  'p7.jpg': require('../assets/photos/p7.jpg'),
  'p9.jpg': require('../assets/photos/p9.jpg'),
  'p10.jpg': require('../assets/photos/p10.jpg'),
  'p11.jpg': require('../assets/photos/p11.jpg'),
  'p13.jpg': require('../assets/photos/p13.jpg'),
  'p15.jpg': require('../assets/photos/p15.jpg'),
  'p16.jpg': require('../assets/photos/p16.jpg'),
  'p17.jpg': require('../assets/photos/p17.jpg'),
  'p18.jpg': require('../assets/photos/p18.jpg'),
  'p19.jpg': require('../assets/photos/p19.jpg'),
  'p20.jpg': require('../assets/photos/p20.jpg'),
  'p21.jpg': require('../assets/photos/p21.jpg'),
  's1.jpg': require('../assets/photos/s1.jpg'),
  's2.jpg': require('../assets/photos/s2.jpg'),
  's3.jpg': require('../assets/photos/s3.jpg'),
  's4.jpg': require('../assets/photos/s4.jpg'),
  's5.jpg': require('../assets/photos/s5.jpg'),
  's6.jpg': require('../assets/photos/s6.jpg'),
  's7.jpg': require('../assets/photos/s7.jpg'),
  's8.jpg': require('../assets/photos/s8.jpg'),
  's9.jpg': require('../assets/photos/s9.jpg'),
  's10.jpg': require('../assets/photos/s10.jpg'),
  's11.jpg': require('../assets/photos/s11.jpg'),
};

const SERVER = API_URL.replace(/\/v1$/, '');

/** A photo inside the app, one added in the admin panel (/photos/...), or any https address. */
export function photoOf(name: string | null): ImageSourcePropType | undefined {
  if (!name) {
    return undefined;
  }
  if (name.startsWith('/photos/')) {
    return { uri: SERVER + name };
  }
  return own[name] ?? (name.startsWith('https://') ? { uri: name } : undefined);
}
