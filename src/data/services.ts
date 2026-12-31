import type { ImageSourcePropType } from 'react-native';

export type ServiceGroup = 'Farming' | 'Garden care' | 'Projects';
export type Service = {
  id: string;
  name: string;
  group: ServiceGroup;
  price: number;
  unit: string;
  about: string;
  includes: string[];
  photo: ImageSourcePropType;
};

export const services: Service[] = [
  { id: 'rooftop', name: 'Rooftop Farming', group: 'Farming', price: 4999, unit: 'per setup', about: 'Grow fresh vegetables on your roof with a complete, waterproof setup.', includes: ['Roof and sunlight check', 'Grow bags and soil mix', 'Seasonal saplings', 'Care training'], photo: require('../assets/photos/s1.jpg') },
  { id: 'terrace', name: 'Terrace & Balcony Garden', group: 'Farming', price: 2499, unit: 'per setup', about: 'A green balcony or terrace planned for your space and sunlight.', includes: ['Layout planning', 'Pots and planters', 'Plant selection', 'First month care tips'], photo: require('../assets/photos/s2.jpg') },
  { id: 'vertical', name: 'Vertical Garden', group: 'Farming', price: 350, unit: 'per sq ft', about: 'Living green walls for homes, shops and offices.', includes: ['Wall frame', 'Plants and liner', 'Drip watering', 'Installation'], photo: require('../assets/photos/s3.jpg') },
  { id: 'indoor', name: 'Indoor Garden', group: 'Farming', price: 1499, unit: 'per room', about: 'Easy-care indoor plants placed for light and clean air.', includes: ['Light check', 'Indoor plants', 'Decorative pots', 'Care card'], photo: require('../assets/photos/s4.jpg') },
  { id: 'landscaping', name: 'Gardening & Landscaping', group: 'Garden care', price: 799, unit: 'per visit', about: 'Trimming, weeding, feeding and shaping by a trained gardener.', includes: ['Pruning and weeding', 'Fertilizer feed', 'Pest check', 'Clean-up'], photo: require('../assets/photos/s5.jpg') },
  { id: 'renovation', name: 'Garden Renovation', group: 'Projects', price: 7999, unit: 'starting', about: 'Turn an old or unused garden into a fresh one.', includes: ['Site visit', 'New design', 'Old plant removal', 'Replanting'], photo: require('../assets/photos/s6.jpg') },
  { id: 'plantation', name: 'Plantation & Maintenance', group: 'Garden care', price: 999, unit: 'per visit', about: 'New plantation with follow-up care so plants survive and grow.', includes: ['Pit digging', 'Saplings', 'Manure', 'Follow-up visit'], photo: require('../assets/photos/s7.jpg') },
  { id: 'lawn', name: 'Lawn Care', group: 'Garden care', price: 599, unit: 'per visit', about: 'Mowing, levelling and feeding for a thick green lawn.', includes: ['Mowing', 'Edge cutting', 'Lawn feed', 'Weed removal'], photo: require('../assets/photos/s8.jpg') },
  { id: 'irrigation', name: 'Irrigation Installation', group: 'Projects', price: 3499, unit: 'starting', about: 'Drip and sprinkler systems that save water and time.', includes: ['Water point check', 'Pipes and drippers', 'Timer setup', 'Testing'], photo: require('../assets/photos/s9.jpg') },
  { id: 'expert', name: 'Expert Consultation', group: 'Garden care', price: 299, unit: 'per call', about: 'Talk to a garden or farm expert about your plants or crop.', includes: ['30 minute call', 'Problem check', 'Written advice'], photo: require('../assets/photos/s10.jpg') },
  { id: 'commercial', name: 'Commercial Garden Projects', group: 'Projects', price: 24999, unit: 'starting', about: 'Gardens for offices, schools, hotels and housing societies.', includes: ['Site inspection', 'Design and quotation', 'Execution team', 'Handover'], photo: require('../assets/photos/s11.jpg') },
];
