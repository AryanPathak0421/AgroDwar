import type { ImageSourcePropType } from 'react-native';
import type { IconName } from '../components/Icon';

export const productGroups = ['Plants', 'Seeds', 'Pots', 'Soil', 'Fertilizer', 'Tools'];

export type Product = {
  id: string;
  name: string;
  note: string;
  group: string;
  price: number;
  mrp: number;
  rating: number;
  about: string;
  /** Products without a photo show a large icon instead. */
  photo?: ImageSourcePropType;
  icon?: IconName;
  soldOut?: boolean;
};

export const products: Product[] = [
  { id: 'snake', name: 'Snake Plant', note: 'Air Purifier', group: 'Plants', price: 449, mrp: 499, rating: 4.9, about: 'Tough indoor plant that needs little light and water.', photo: require('../assets/photos/p17.jpg') },
  { id: 'areca', name: 'Areca Palm', note: 'Indoor', group: 'Plants', price: 879, mrp: 999, rating: 4.9, about: 'Soft green palm for a bright room or office desk.', photo: require('../assets/photos/p18.jpg') },
  { id: 'aloe', name: 'Aloe Vera', note: 'Sunny window', group: 'Plants', price: 199, mrp: 249, rating: 4.9, about: 'Easy succulent in a clay pot. Water it once a week.', photo: require('../assets/photos/p19.jpg') },
  { id: 'spider', name: 'Spider Plant', note: 'Low Light', group: 'Plants', price: 349, mrp: 399, rating: 4.9, about: 'Arching striped leaves. Cleans the air and grows well in low light.', photo: require('../assets/photos/p20.jpg') },
  { id: 'bonsai', name: 'Bonsai Tree', note: 'Outdoor, 5 years', group: 'Plants', price: 1499, mrp: 1799, rating: 4.9, about: 'Shaped bonsai in a ceramic tray. Needs morning sun.', photo: require('../assets/photos/p21.jpg') },
  { id: 'vegseeds', name: 'Vegetable Seed Pack', note: '10 varieties', group: 'Seeds', price: 249, mrp: 350, rating: 4.8, about: 'Ten kitchen garden vegetables with a sowing guide.', photo: require('../assets/photos/p6.jpg') },
  { id: 'kit', name: 'Kitchen Garden Kit', note: 'Starter', group: 'Tools', price: 799, mrp: 1099, rating: 4.8, about: 'Grow bags, soil, compost, seeds and tools in one box.', photo: require('../assets/photos/p16.jpg') },
  { id: 'tulsi', name: 'Tulsi Plant', note: '4 inch pot', group: 'Plants', price: 99, mrp: 149, rating: 4.7, about: 'Healthy tulsi in a nursery pot. Needs 4 to 5 hours of sunlight.', photo: require('../assets/photos/p1.jpg') },
  { id: 'vermi', name: 'Vermicompost', note: '5 kg', group: 'Fertilizer', price: 179, mrp: 240, rating: 4.7, about: 'Organic compost for all plants. No bad smell.', photo: require('../assets/photos/p11.jpg') },
  { id: 'money', name: 'Money Plant', note: 'Hanging', group: 'Plants', price: 269, mrp: 299, rating: 4.6, about: 'Easy indoor plant that grows in soil or water.', photo: require('../assets/photos/p2.jpg') },
  { id: 'growbags', name: 'Grow Bags', note: '12 x 12 in, set of 5', group: 'Pots', price: 299, mrp: 399, rating: 4.6, about: 'UV-treated grow bags with drain holes.', icon: 'sack' },
  { id: 'toolset', name: 'Garden Tool Set', note: '5 pieces', group: 'Tools', price: 499, mrp: 699, rating: 4.6, about: 'Trowel, fork, weeder, cultivator and pruner.', photo: require('../assets/photos/p13.jpg') },
  { id: 'mango', name: 'Mango Sapling', note: '2 ft', group: 'Plants', price: 349, mrp: 450, rating: 4.5, about: 'Grafted mango sapling for garden or farm planting.', photo: require('../assets/photos/p4.jpg') },
  { id: 'tomato', name: 'Tomato Seeds', note: '50 seeds', group: 'Seeds', price: 49, mrp: 70, rating: 4.5, about: 'High germination hybrid tomato seeds for pots and fields.', photo: require('../assets/photos/p5.jpg') },
  { id: 'soilmix', name: 'Potting Soil Mix', note: '5 kg', group: 'Soil', price: 199, mrp: 260, rating: 4.5, about: 'Ready mix of soil, cocopeat and compost.', photo: require('../assets/photos/p10.jpg') },
  { id: 'drip', name: 'Drip Irrigation Kit', note: '50 plants', group: 'Tools', price: 899, mrp: 1299, rating: 4.5, about: 'Pipes, drippers and connectors for home gardens.', photo: require('../assets/photos/p15.jpg') },
  { id: 'rose', name: 'Rose Sapling', note: '6 inch pot', group: 'Plants', price: 179, mrp: 249, rating: 4.4, about: 'Grafted red rose. Keep in full sunlight and water daily.', photo: require('../assets/photos/p3.jpg') },
  { id: 'planter', name: 'Ceramic Planter', note: '6 inch', group: 'Pots', price: 449, mrp: 599, rating: 4.4, about: 'Glazed planter with a drain hole and plate.', photo: require('../assets/photos/p9.jpg') },
  { id: 'neem', name: 'Neem Cake Powder', note: '1 kg', group: 'Fertilizer', price: 149, mrp: 199, rating: 4.4, about: 'Natural plant food that also keeps soil pests away.', icon: 'fertilizer' },
  { id: 'marigold', name: 'Marigold Seeds', note: '40 seeds', group: 'Seeds', price: 39, mrp: 60, rating: 4.3, about: 'Bright orange marigold, flowers in about 8 weeks.', photo: require('../assets/photos/p7.jpg'), soldOut: true },
  { id: 'sprayer', name: 'Pressure Sprayer', note: '2 litre', group: 'Tools', price: 349, mrp: 499, rating: 4.3, about: 'Hand pump sprayer with an adjustable nozzle.', icon: 'spray' },
];

/** Suggestions follow the catalogue order; the shop lists best rated first. */
const catalogue = ['tulsi', 'money', 'rose', 'mango', 'tomato', 'vegseeds', 'marigold', 'growbags', 'planter', 'soilmix', 'vermi', 'neem', 'toolset', 'sprayer', 'drip', 'kit', 'snake', 'areca', 'aloe', 'spider', 'bonsai'];

export const suggestions = (group: string, skip: (id: string) => boolean) =>
  catalogue
    .map(id => products.find(p => p.id === id)!)
    .filter(p => p.group === group && !skip(p.id));
