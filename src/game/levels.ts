import type { MapData } from './world';

export type MissionKey = 'fish' | 'friend' | 'landmark' | 'kitten';

export interface LandmarkDef {
  label: string;
  match?: string; // part of a name in the OpenStreetMap data
  lat?: number; // or a fixed coordinate, for places the data does not name
  lon?: number;
}

export interface LevelDef {
  id: string;
  name: string;
  sub: string;
  load: () => MapData;
  start: string;
  landmarks: LandmarkDef[];
  fish: number;
  friend: number;
  kitten: number;
  dogs: number;
  sleepers: number;
  cars: number;
  par: number; // seconds for the time star
  seed: number;
  walls: string[];
  roofs: string[];
}

const TERRACOTTA = ['#b5523b', '#c4623f', '#a8472f', '#cf7550', '#9c4a35', '#b85c46'];

export const LEVELS: LevelDef[] = [
  {
    id: 'balat',
    name: 'Balat',
    sub: 'Renkli evler ve Haliç kıyısı',
    load: () => require('../../assets/maps/balat.json'),
    start: 'Renkli Merdivenler',
    landmarks: [
      { match: 'Fener Rum Lisesi', label: 'Kırmızı Mektep' },
      { match: 'Sveti Stefan', label: 'Demir Kilise' },
      { match: 'Fethiye Camii', label: 'Fethiye Camii' },
    ],
    fish: 6, friend: 2, kitten: 0, dogs: 1, sleepers: 1, cars: 5, par: 240, seed: 11,
    walls: ['#e4572e', '#f3a712', '#2a9d8f', '#a8c256', '#d77a9a', '#5b8bd9', '#f2d16b', '#ef8354'],
    roofs: TERRACOTTA,
  },
  {
    id: 'cihangir',
    name: 'Cihangir',
    sub: 'Kedilerin başkenti, Galata yokuşları',
    load: () => require('../../assets/maps/cihangir.json'),
    start: 'Firuzağa Camisi',
    landmarks: [
      { match: 'Masumiyet Müzesi', label: 'Masumiyet Müzesi' },
      { match: 'Cihangir Camii', label: 'Cihangir Camii' },
      { match: 'Galata Kulesi', label: 'Galata Kulesi' },
    ],
    fish: 7, friend: 3, kitten: 1, dogs: 2, sleepers: 1, cars: 6, par: 330, seed: 23,
    walls: ['#e9d8a6', '#d4a373', '#cdb4db', '#e5989b', '#b5c99a', '#f1e3c8', '#a3b18a'],
    roofs: TERRACOTTA,
  },
  {
    id: 'kadikoy',
    name: 'Kadıköy',
    sub: 'Çarşı, Kadife Sokak ve Moda',
    load: () => require('../../assets/maps/kadikoy.json'),
    start: 'Kadıköy',
    landmarks: [
      { match: 'Kadife sokak', label: 'Kadife Sokak' },
      { match: 'Rıza paşa çeşmesi', label: 'Rıza Paşa Çeşmesi' },
      { match: 'All Saints Moda', label: 'Moda İngiliz Kilisesi' },
    ],
    fish: 8, friend: 2, kitten: 2, dogs: 2, sleepers: 2, cars: 8, par: 360, seed: 37,
    walls: ['#f4a261', '#e9c46a', '#90be6d', '#f28482', '#84a59d', '#f6bd60', '#cdb4db'],
    roofs: TERRACOTTA,
  },
  {
    id: 'uskudar',
    name: 'Üsküdar',
    sub: 'Camiler ve Kız Kulesi manzarası',
    load: () => require('../../assets/maps/uskudar.json'),
    start: 'Üsküdar İskelesi',
    landmarks: [
      { match: 'Mihrimah Sultan Camii', label: 'Mihrimah Sultan Camii' },
      { match: 'Şemsi Paşa Camii', label: 'Şemsi Paşa Camii' },
      { label: 'Kız Kulesi', lat: 41.02111, lon: 29.00408 },
    ],
    fish: 8, friend: 3, kitten: 2, dogs: 3, sleepers: 1, cars: 8, par: 420, seed: 41,
    walls: ['#e9d8a6', '#ddb892', '#b08968', '#d4a373', '#ccd5ae', '#e6ccb2'],
    roofs: TERRACOTTA,
  },
  {
    id: 'sultanahmet',
    name: 'Sultanahmet',
    sub: 'Kubbeler, sarnıçlar ve saraylar',
    load: () => require('../../assets/maps/sultanahmet.json'),
    start: 'Sultan Ahmet Camii',
    landmarks: [
      { match: 'Yılanlı Sütun', label: 'Yılanlı Sütun' },
      { match: 'Yerebatan Sarnıcı', label: 'Yerebatan Sarnıcı' },
      { match: 'Ayasofya', label: 'Ayasofya' },
      { match: 'Topkapı Sarayı', label: 'Topkapı Sarayı' },
    ],
    fish: 10, friend: 3, kitten: 3, dogs: 3, sleepers: 2, cars: 8, par: 480, seed: 59,
    walls: ['#e6d5b8', '#d9c3a0', '#c9ad86', '#e8dcc6', '#bfa37a', '#d6c5a8'],
    roofs: TERRACOTTA,
  },
];

export const MISSION_LABEL: Record<MissionKey, string> = {
  fish: 'Balık topla',
  friend: 'Mahalleliyle dost ol',
  landmark: 'Keşfet',
  kitten: 'Yavruyu yuvaya götür',
};

export const POINTS = { fish: 50, friend: 100, landmark: 150, kitten: 120, noHit: 200, perSecond: 2 };

export const RANKS: [number, string][] = [
  [0, 'Yavru Kedi'],
  [60, 'Sokak Kedisi'],
  [150, 'Mahalle Kedisi'],
  [280, 'Semt Kedisi'],
  [450, 'Yaka Efendisi'],
  [700, 'İstanbul Efsanesi'],
];

export function rankOf(xp: number) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
  return i;
}

export interface CatSkin { id: string; name: string; rank: number; body: string; dark: string; belly: string; eye: string; eye2?: string; stripes?: boolean }

export const CATS: CatSkin[] = [
  { id: 'sarman', name: 'Sarman', rank: 0, body: '#e8913a', dark: '#b8621c', belly: '#f6d2a2', eye: '#3a6b2a' },
  { id: 'tekir', name: 'Tekir', rank: 1, body: '#8c8a85', dark: '#4f4d49', belly: '#d8d4cb', eye: '#6b8f2a', stripes: true },
  { id: 'karabas', name: 'Karabaş', rank: 2, body: '#2a2a30', dark: '#111114', belly: '#3a3a42', eye: '#f5d142' },
  { id: 'pamuk', name: 'Pamuk', rank: 3, body: '#f3efe8', dark: '#c9c2b6', belly: '#ffffff', eye: '#4a90c2' },
  { id: 'duman', name: 'Duman', rank: 4, body: '#7a8796', dark: '#4c5663', belly: '#aab5c1', eye: '#e0a030' },
  { id: 'van', name: 'Van', rank: 5, body: '#fbfaf6', dark: '#d4cfc4', belly: '#ffffff', eye: '#3d8bd9', eye2: '#e0a030' },
];
