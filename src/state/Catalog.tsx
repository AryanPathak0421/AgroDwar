import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState as Phone, ImageSourcePropType } from 'react-native';
import { api, CatalogData, isCatalog } from '../api';
import { IconName, isIcon } from '../components/Icon';
import type { Booking } from '../data/bookings';
import { photoOf } from '../data/photos';
import { saveCatalog } from './storage';

type Raw<K extends 'services' | 'products' | 'machines'> = CatalogData[K][number];
export type Service = Omit<Raw<'services'>, 'photo'> & { photo: ImageSourcePropType };
export type Machine = Omit<Raw<'machines'>, 'photo'> & { photo: ImageSourcePropType };
/** Products without a photo show a large icon instead. */
export type Product = Omit<Raw<'products'>, 'photo' | 'icon'> & {
  photo?: ImageSourcePropType;
  icon: IconName;
};

const greenery = require('../assets/photos/s5.jpg');
const amc = require('../assets/photos/amcphoto.jpg');
const drone = require('../assets/photos/drone.jpg');
const business = require('../assets/photos/s11.jpg');
const REFRESH_AFTER = 60_000;

const groupsOf = (items: { group: string }[]) => [...new Set(items.map(x => x.group))];
const onHome = <T extends { home: number | null }>(items: T[]) =>
  items.filter(x => x.home !== null).sort((a, b) => a.home! - b.home!);

function prepare(data: CatalogData) {
  const services: Service[] = data.services.map(x => ({ ...x, photo: photoOf(x.photo) ?? greenery }));
  const machines: Machine[] = data.machines.map(x => ({ ...x, photo: photoOf(x.photo) ?? greenery }));
  /** In the server's order, used for suggestions. */
  const inOrder: Product[] = data.products.map(x => ({
    ...x,
    photo: photoOf(x.photo),
    icon: isIcon(x.icon) ? x.icon : 'package',
  }));
  /** The shop lists the best rated first. */
  const products = [...inOrder].sort((a, b) => b.rating - a.rating);
  return {
    ...data,
    couponsFor: (kind: Booking['kind']) => data.coupons.filter(c => c.kinds.includes(kind)),
    banners: data.banners.map(x => ({ ...x, photo: photoOf(x.photo) })),
    services,
    machines,
    products,
    serviceGroups: groupsOf(services),
    productGroups: groupsOf(inOrder),
    homeServices: onHome(services),
    bestSellers: onHome(inOrder),
    service: (id: string) => services.find(x => x.id === id),
    machine: (id: string) => machines.find(x => x.id === id),
    product: (id: string) => inOrder.find(x => x.id === id),
    suggestions: (group: string, skip: (id: string) => boolean) =>
      inOrder.filter(p => p.group === group && !skip(p.id)),
    /**
     * Photos are looked up, never saved: the numbers that require() gives can
     * change with every build. `thumb` is missing for products without a photo.
     */
    bookingPhotos({ kind, itemId }: Pick<Booking, 'kind' | 'itemId'>): {
      photo: ImageSourcePropType;
      thumb?: ImageSourcePropType;
    } {
      const own = {
        service: () => services.find(x => x.id === itemId)?.photo,
        order: () => inOrder.find(x => x.id === itemId)?.photo,
        rental: () => machines.find(x => x.id === itemId)?.photo,
        amc: () => amc,
        drone: () => drone,
        b2b: () => business,
      }[kind]();
      return { photo: own ?? greenery, thumb: own };
    },
  };
}

const Context = createContext<(ReturnType<typeof prepare> & { refresh: () => Promise<void> }) | null>(null);

/**
 * Shows the last known catalog at once and asks the server for a newer one at the start and
 * whenever the app comes back to the front. Without internet the last known one stays.
 */
export function CatalogProvider({ saved, children }: { saved: CatalogData; children: ReactNode }) {
  const [data, setData] = useState(saved);
  const asked = useRef(0);
  const open = useRef(true);
  const refresh = useCallback(async () => {
    asked.current = Date.now();
    try {
      const next = await api.catalog();
      if (open.current && isCatalog(next)) {
        setData(next);
        saveCatalog(next);
      }
    } catch {
      // Try again the next time the app is opened.
      asked.current = 0;
    }
  }, []);
  useEffect(() => {
    open.current = true;
    refresh();
    const listener = Phone.addEventListener('change', state => {
      if (state === 'active' && Date.now() - asked.current >= REFRESH_AFTER) {
        refresh();
      }
    });
    return () => {
      open.current = false;
      listener.remove();
    };
  }, [refresh]);
  const value = useMemo(() => ({ ...prepare(data), refresh }), [data, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useCatalog() {
  const value = useContext(Context);
  if (!value) {
    throw new Error('useCatalog must be used inside CatalogProvider');
  }
  return value;
}
