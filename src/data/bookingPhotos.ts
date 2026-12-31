import type { ImageSourcePropType } from 'react-native';
import type { Booking } from './bookings';
import { machines } from './machines';
import { products } from './products';
import { services } from './services';

const amc = require('../assets/photos/amcphoto.jpg');
const drone = require('../assets/photos/drone.jpg');
const business = require('../assets/photos/s11.jpg');
const shop = require('../assets/photos/s5.jpg');

/**
 * Photos are looked up, never saved: the numbers that require() gives can
 * change with every build. `thumb` is missing for products without a photo.
 */
export function bookingPhotos({ kind, itemId }: Pick<Booking, 'kind' | 'itemId'>): {
  photo: ImageSourcePropType;
  thumb?: ImageSourcePropType;
} {
  const own = {
    service: () => services.find(x => x.id === itemId)?.photo,
    order: () => products.find(x => x.id === itemId)?.photo,
    rental: () => machines.find(x => x.id === itemId)?.photo,
    amc: () => amc,
    drone: () => drone,
    b2b: () => business,
  }[kind]();
  return { photo: own ?? shop, thumb: own };
}
