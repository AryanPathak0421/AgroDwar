import type { ImageSourcePropType } from 'react-native';

export type Machine = {
  id: string;
  name: string;
  owner: string;
  km: number;
  rates: { Hour: number; Day: number; Week: number; Month: number };
  driver: number;
  delivery: number;
  deposit: number;
  specs: string[];
  available: boolean;
  photo: ImageSourcePropType;
};

export const machines: Machine[] = [
  { id: 'tractor', name: 'Tractor 45 HP', owner: 'Aanand Agro Rentals', km: 3.2, rates: { Hour: 700, Day: 4500, Week: 27000, Month: 95000 }, driver: 800, delivery: 600, deposit: 5000, specs: ['45 HP diesel', 'Power steering', '1600 kg lift'], available: true, photo: require('../assets/photos/e1.jpg') },
  { id: 'thresher', name: 'Thresher', owner: 'Kisan Machinery Point', km: 5.6, rates: { Hour: 900, Day: 5500, Week: 33000, Month: 110000 }, driver: 900, delivery: 900, deposit: 6000, specs: ['Wheat, soybean and gram', '35 HP and above', '12 quintal per hour'], available: true, photo: require('../assets/photos/e2.jpg') },
  { id: 'rotavator', name: 'Rotavator 6 ft', owner: 'Aanand Agro Rentals', km: 3.2, rates: { Hour: 500, Day: 3000, Week: 18000, Month: 60000 }, driver: 700, delivery: 500, deposit: 3000, specs: ['6 ft width', '42 blades', '40 HP and above'], available: true, photo: require('../assets/photos/e3.jpg') },
  { id: 'tiller', name: 'Power Tiller', owner: 'Shree Farm Tools', km: 7.1, rates: { Hour: 300, Day: 1800, Week: 10800, Month: 36000 }, driver: 600, delivery: 400, deposit: 2000, specs: ['12 HP diesel', 'Good for small fields'], available: true, photo: require('../assets/photos/e4.jpg') },
  { id: 'pump', name: 'Water Pump 5 HP', owner: 'Shree Farm Tools', km: 7.1, rates: { Hour: 120, Day: 700, Week: 4200, Month: 14000 }, driver: 500, delivery: 250, deposit: 1000, specs: ['5 HP diesel', '3 inch outlet'], available: false, photo: require('../assets/photos/e5.jpg') },
];
