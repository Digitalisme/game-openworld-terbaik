/** Ikan yang bisa dipancing dan tempat kawanannya berkumpul. */
export interface Fish {
  id: string;
  name: string;
  water: 'laut' | 'tawar';
  cm: [number, number];
  /** Makin besar makin sering menyambar. */
  odds: number;
  /** Upah kepeng untuk tangkapan pertama jenis ini. */
  kepeng: number;
  tint: number;
  /** Hanya muncul dari senja sampai fajar. */
  night?: boolean;
}
/** Kawanan ikan; terlihat sebagai riak yang berputar. */
export const SCHOOLS: { x: number; z: number; water: Fish['water'] }[] = [
  { x: -165.5, z: 765, water: 'laut' }, // ujung dermaga Kampung Muara
  { x: -180, z: 735, water: 'laut' }, // sisi dermaga
  { x: -28.1, z: 481.2, water: 'tawar' }, // sungai di dekat Bukit Pesisir
  { x: -439.4, z: -384.8, water: 'tawar' }, // Danau Wening, utara
  { x: -406.4, z: -396.6, water: 'tawar' },
  { x: -458.7, z: -575.3, water: 'tawar' }, // Danau Wening, selatan
  { x: -450.4, z: 700.9, water: 'laut' }, // pantai barat
  { x: 429.6, z: 712.4, water: 'laut' }, // pantai tenggara
  { x: 764.8, z: 467.8, water: 'laut' }, // pantai timur
  { x: 833.6, z: 718.5, water: 'laut' }, // Pulau Mercu
  { x: -1003.3, z: 84.2, water: 'laut' }, // Padang Sabana
  { x: -25.6, z: -887.4, water: 'laut' }, // pantai utara
];
export const FISH: Fish[] = [
  { id: 'layang', name: 'Ikan layang', water: 'laut', cm: [16, 32], odds: 5, kepeng: 10, tint: 0x9fc0d8 },
  { id: 'kembung', name: 'Kembung', water: 'laut', cm: [18, 36], odds: 5, kepeng: 10, tint: 0x86b8a6 },
  { id: 'kakap', name: 'Kakap merah', water: 'laut', cm: [30, 78], odds: 3, kepeng: 25, tint: 0xe2553c },
  { id: 'tongkol', name: 'Tongkol', water: 'laut', cm: [38, 82], odds: 2, kepeng: 30, tint: 0x4d73a0 },
  { id: 'kerapu', name: 'Kerapu macan', water: 'laut', cm: [35, 95], odds: 1, kepeng: 60, tint: 0xa8824e },
  { id: 'nila', name: 'Nila', water: 'tawar', cm: [14, 36], odds: 5, kepeng: 10, tint: 0x9aa79a },
  { id: 'mas', name: 'Ikan mas', water: 'tawar', cm: [20, 58], odds: 4, kepeng: 15, tint: 0xf0a42c },
  { id: 'gurame', name: 'Gurame', water: 'tawar', cm: [24, 62], odds: 3, kepeng: 25, tint: 0xa08a70 },
  { id: 'gabus', name: 'Gabus', water: 'tawar', cm: [28, 74], odds: 2, kepeng: 30, tint: 0x646450 },
  { id: 'arwana', name: 'Arwana emas', water: 'tawar', cm: [45, 88], odds: 1.4, kepeng: 100, tint: 0xffcf3a, night: true },
];
