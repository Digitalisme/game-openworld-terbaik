/** Seluruh naskah, misi, dan isi permainan. */
export type ShrineId = 'pesisir' | 'sabana' | 'rimba' | 'danau' | 'mercu' | 'kabut' | 'kawah';

export interface ShrineInfo {
  name: string;
  place: string;
  trial: string;
  hint: string;
  gift: string;
  giftText: string;
}
export const SHRINES: Record<ShrineId, ShrineInfo> = {
  pesisir: { name: 'Lentera Pesisir', place: 'Bukit Pesisir', trial: 'Usir gerombolan topeng', hint: 'Kalahkan topeng yang mengepung sanggar.', gift: 'Layangan Garuda', giftText: 'Layangan Kakek kini bisa membawamu terbang. Lompat, lalu tekan lompat sekali lagi di udara.' },
  sabana: { name: 'Lentera Sabana', place: 'Tebing Sabana', trial: 'Lomba gelang angin', hint: 'Terbang melewati semua gelang sebelum waktu habis.', gift: 'Hembus', giftText: 'Panggil angin dari bawah kakimu dan melesat ke langit.' },
  rimba: { name: 'Lentera Rimba', place: 'Rimba Wanara', trial: 'Tirukan nada gong', hint: 'Dengarkan urutannya, lalu pukul gong yang sama.', gift: 'Hentak', giftText: 'Hentakan tanah yang melempar semua musuh di sekelilingmu.' },
  danau: { name: 'Lentera Danau', place: 'Danau Wening', trial: 'Kumpulkan kunang-kunang', hint: 'Tangkap tujuh kunang-kunang di sekitar danau.', gift: 'Embun', giftText: 'Embun danau memulihkan nyawamu kapan saja kamu butuh.' },
  mercu: { name: 'Lentera Mercu', place: 'Pulau Mercu', trial: 'Nyalakan api mercusuar', hint: 'Naiki mercusuar dan nyalakan apinya, lalu kembali ke sanggar.', gift: 'Arus', giftText: 'Laut mengenalmu. Berenang tidak lagi melelahkan dan perahumu lebih kencang.' },
  kabut: { name: 'Lentera Kabut', place: 'Pulau Kabut', trial: 'Tahan tiga gelombang', hint: 'Bertahan dari tiga gelombang topeng.', gift: 'Tebas Api', giftText: 'Kerismu melepas sabit api yang menembus barisan musuh.' },
  kawah: { name: 'Lentera Kawah', place: 'Kawah Gunung Kala', trial: 'Kalahkan Buto Kala', hint: 'Buto Kala menjaga lentera terakhir.', gift: 'Garuda', giftText: 'Garuda mau membawamu ke mana saja di Kepulauan Nusa.' },
};
export const SHRINE_ORDER: ShrineId[] = ['pesisir', 'sabana', 'rimba', 'danau', 'mercu', 'kabut', 'kawah'];

export interface Skill {
  id: number;
  name: string;
  from: ShrineId;
  cool: number;
  icon: string;
}
export const SKILLS: Skill[] = [
  { id: 0, name: 'Hembus', from: 'sabana', cool: 14, icon: 'hembus' },
  { id: 1, name: 'Embun', from: 'danau', cool: 32, icon: 'embun' },
  { id: 2, name: 'Tebas Api', from: 'kabut', cool: 7, icon: 'tebas' },
  { id: 3, name: 'Hentak', from: 'rimba', cool: 11, icon: 'hentak' },
];

export const INTRO = [
  'Dahulu, tujuh lentera menjaga Kepulauan Nusa dari Kabut Lali, kabut yang membuat orang lupa jalan pulang.',
  'Tiga malam lalu Buto Kala bangun di kawah gunung. Ia menelan cahaya lentera itu, satu demi satu.',
  'Di Kampung Muara, Kakek Wira menyelesaikan satu layangan terakhir. Rangkanya disusun dari bulu Garuda.',
  'Pagi ini, layangan itu menjadi milikmu.',
];
export const ENDING = [
  'Cahaya ketujuh menyala, dan matahari kembali ke tempatnya.',
  'Dari kawah yang tenang, Garuda bangkit. Bulu-bulu yang kamu kumpulkan ternyata miliknya.',
  'Orang-orang mulai mengingat lagi: jalan pulang, nama tetangga, lagu lama di tepi pantai.',
  'Di atas Kampung Muara, ratusan layangan naik bersamaan.',
];

export interface Line {
  who?: string;
  t: string;
}
export interface NpcInfo {
  id: string;
  name: string;
  model: string;
  /** Posisi relatif kampung [dx, dz] atau mutlak bila `abs`. */
  at: [number, number];
  abs?: boolean;
  yaw: number;
  roam?: number;
  idle?: string;
  chat: string[][];
  night?: string[];
}
export const NPCS: NpcInfo[] = [
  { id: 'kakek', name: 'Kakek Wira', model: 'kakek', at: [-36.5, 18], yaw: 1.4, chat: [['Angin hari ini bagus. Layangan yang baik tahu kapan harus diam dan kapan harus naik.'], ['Bulu Garuda tersebar di seluruh kepulauan. Bawa ke altar di Candi Purnama, nanti tubuhmu makin kuat.'], ['Kalau tersesat, cari menara bambu. Dari atas, semua jalan kelihatan.']] },
  { id: 'sari', name: 'Bu Sari', model: 'ibu', at: [-14.6, 32], yaw: 1.57, chat: [['Mangga manis, nasi goreng hangat. Petualang juga perlu makan.']] },
  { id: 'joko', name: 'Pak Joko', model: 'petani', at: [-262, 262], abs: true, yaw: 2.4, chat: [['Padi di teras atas sudah menguning. Sebentar lagi panen.'], ['Kuda di sabana itu tidak liar betul. Dekati pelan-pelan, mereka mau ditunggangi.']] },
  { id: 'umar', name: 'Bang Umar', model: 'nelayan', at: [3.4, 124], yaw: -1.2, chat: [['Ombak di selatan tenang. Kalau badai datang, merapat dulu.'], ['Perahuku boleh kamu pakai. Asal jangan ditabrakkan ke karang.'], ['Lihat riak yang berputar di air itu? Kawanan ikan. Duduk di tepinya, lempar kail, lalu tarik begitu pelampungnya tenggelam.']] },
  { id: 'laras', name: 'Laras', model: 'gadis', at: [6.5, -10], yaw: -0.6, chat: [['Tarian topeng tidak lengkap tanpa penabuh gong.'], ['Kata nenekku, Buto Kala dulu penjaga gunung. Ia lupa siapa dirinya.']] },
  { id: 'dimas', name: 'Dimas', model: 'bocah', at: [-24, 4], yaw: 0.4, roam: 9, chat: [['Aku mau bikin layangan yang lebih besar dari rumah!'], ['Kak, pernah lihat pulau yang melayang di dekat gunung?']] },
  { id: 'wati', name: 'Mak Wati', model: 'ibu', at: [22, -14], yaw: -2.2, roam: 5, chat: [['Air sumur ini tidak pernah kering, berkat Danau Wening di atas sana.']] },
  { id: 'budi', name: 'Budi', model: 'petani', at: [28, 26], yaw: 2.7, roam: 7, chat: [['Kemarin gerobakku dicegat topeng dekat jalan ke candi. Hati-hati.']] },
];

export type Step =
  | { k: 'talk'; npc: string; text: string; lines: Line[] }
  | { k: 'shrine'; id: ShrineId; text: string }
  | { k: 'shrines'; n: number; text: string }
  | { k: 'collect'; item: string; n: number; text: string }
  | { k: 'camp'; i: number; text: string }
  | { k: 'goats'; n: number; text: string }
  | { k: 'reach'; at: [number, number]; r: number; text: string; high?: number }
  | { k: 'race'; id: string; text: string };

export interface Quest {
  id: string;
  title: string;
  main?: boolean;
  giver: string;
  need?: string;
  offer: Line[];
  steps: Step[];
  done: Line[];
  reward: { kepeng?: number; mangga?: number; hp?: number; sta?: number; item?: string };
}

export const QUESTS: Quest[] = [
  {
    id: 'utama', title: 'Tujuh Lentera', main: true, giver: 'kakek',
    offer: [
      { t: 'Kamu bangun juga. Kemarilah, lihat ini.' },
      { t: 'Layangan terakhir buatan Kakek. Rangkanya bulu Garuda, benangnya doa ibumu.' },
      { t: 'Tapi ia belum mau terbang. Layangan ini butuh cahaya lentera, dan semua lentera sudah ditelan Buto Kala.' },
      { t: 'Bawa keris ini. Seberangi jembatan, naik ke Bukit Pesisir, dan nyalakan lentera pertama.' },
    ],
    steps: [
      { k: 'shrine', id: 'pesisir', text: 'Nyalakan Lentera Pesisir' },
      { k: 'talk', npc: 'kakek', text: 'Kembali ke Kakek Wira', lines: [{ t: 'Lihat, talinya menegang sendiri. Ia mengenalmu.' }, { t: 'Masih ada lima lentera di seluruh kepulauan, dan satu lagi di kawah. Urutannya terserah kamu.' }, { t: 'Setiap lentera akan memberimu kekuatan. Kumpulkan dulu keenamnya sebelum menantang Buto Kala.' }, { t: 'Buka peta untuk melihat tempatnya. Terbanglah.' }] },
      { k: 'shrines', n: 6, text: 'Nyalakan enam lentera kepulauan' },
      { k: 'shrine', id: 'kawah', text: 'Hadapi Buto Kala di kawah Gunung Kala' },
      { k: 'talk', npc: 'kakek', text: 'Pulang ke Kampung Muara', lines: [{ t: 'Kakek melihat langitnya dari sini. Matahari padam, lalu menyala lagi.' }, { t: 'Garuda itu sahabat lama keluarga kita. Sekarang giliranmu menjaganya.' }, { t: 'Duduklah sebentar. Setelah itu, terbanglah ke mana pun kamu mau.' }] },
    ],
    done: [], reward: { kepeng: 300 },
  },
  {
    id: 'mangga', title: 'Mangga untuk Bu Sari', giver: 'sari',
    offer: [{ t: 'Daganganku habis diborong orang candi. Bisa carikan lima mangga?' }, { t: 'Pohon-pohonnya tersebar di sekitar kampung dan sawah. Yang matang jatuh ke tanah.' }],
    steps: [{ k: 'collect', item: 'mangga', n: 5, text: 'Kumpulkan mangga' }, { k: 'talk', npc: 'sari', text: 'Antar mangga ke Bu Sari', lines: [{ t: 'Wah, ranum semua! Ini upahmu, dan sebungkus nasi goreng buat di jalan.' }] }],
    done: [], reward: { kepeng: 60, item: 'nasi' },
  },
  {
    id: 'kambing', title: 'Kambing Kabur', giver: 'joko',
    offer: [{ t: 'Tiga kambingku lepas ke sabana. Tiap kudekati, mereka lari ke arah tebing.' }, { t: 'Kamu lebih lincah. Pegang saja, nanti mereka pulang sendiri.' }],
    steps: [{ k: 'goats', n: 3, text: 'Tangkap kambing di sabana' }, { k: 'talk', npc: 'joko', text: 'Beri tahu Pak Joko', lines: [{ t: 'Mereka sudah di kandang, bau rumput sabana semua. Terima kasih!' }, { t: 'Ambil pelana ini. Kuda mana pun yang kamu tunggangi akan datang kalau kamu bersiul.' }] }],
    done: [], reward: { kepeng: 80, sta: 10 },
  },
  {
    id: 'topeng', title: 'Topeng Tari Laras', giver: 'laras',
    offer: [{ t: 'Gerombolan di tepi rimba mencuri topeng tariku. Itu peninggalan nenek.' }, { t: 'Kemah mereka di sebelah timur candi. Tolong rebut kembali.' }],
    steps: [{ k: 'camp', i: 4, text: 'Bersihkan kemah di tepi rimba' }, { k: 'talk', npc: 'laras', text: 'Kembalikan topeng Laras', lines: [{ t: 'Tidak lecet sedikit pun! Malam ini aku menari untukmu.' }] }],
    done: [], reward: { kepeng: 90, hp: 20 },
  },
  {
    id: 'naga', title: 'Kiriman ke Pulau Naga', giver: 'umar', need: 'pesisir',
    offer: [{ t: 'Ada kiriman obat untuk penjaga reruntuhan di Pulau Naga, barat daya dari sini.' }, { t: 'Aku tidak berani. Komodonya besar-besar. Pakai perahuku saja.' }],
    steps: [{ k: 'reach', at: [-1040, 780], r: 14, text: 'Antar obat ke reruntuhan Pulau Naga' }, { k: 'talk', npc: 'umar', text: 'Kembali ke Bang Umar', lines: [{ t: 'Sampai dengan selamat? Kamu pelaut sejati.' }] }],
    done: [], reward: { kepeng: 120, sta: 10 },
  },
  {
    id: 'layang', title: 'Balapan Layangan', giver: 'dimas', need: 'pesisir',
    offer: [{ t: 'Kak! Aku pasang gelang di langit dari menara bambu sampai pantai.' }, { t: 'Kalau Kakak bisa melewati semuanya, aku kasih rahasia!' }],
    steps: [{ k: 'race', id: 'dimas', text: 'Selesaikan lomba dari menara di barat kampung' }, { k: 'talk', npc: 'dimas', text: 'Ceritakan pada Dimas', lines: [{ t: 'Keren banget! Rahasianya: ada pulau melayang di timur gunung, dan di atasnya ada candi kecil.' }, { t: 'Aku tahu karena layanganku pernah putus dan nyangkut di sana.' }] }],
    done: [], reward: { kepeng: 70, hp: 10 },
  },
];

export const SHOP = [
  { id: 'mangga', name: 'Mangga', desc: 'Memulihkan 30 nyawa.', price: 8 },
  { id: 'nasi', name: 'Nasi goreng', desc: 'Memulihkan 70 nyawa dan menguatkan serangan selama dua menit.', price: 22 },
  { id: 'jamu', name: 'Jamu kuat', desc: 'Stamina penuh dan tidak berkurang selama satu menit.', price: 30 },
  { id: 'asah', name: 'Asah keris', desc: 'Serangan naik 20 persen selamanya. Bisa sampai empat kali.', price: 90 },
  { id: 'peta', name: 'Peta harta', desc: 'Menandai peti dan bulu Garuda terdekat di peta.', price: 45 },
] as const;

/** Bulu Garuda: [x, z, tinggi di atas permukaan]. */
export const FEATHERS: [number, number, number][] = [
  [-172, 588, 10.6], [-172, 532, 8.9], [-322, 512, 13], [-33, 505, 3.2], [66, 462, 11.8], [180, 330, 1.2], [250, 122, 34.6], [214, 94, 9.2], [286, 154, 9.2], [404, -52, 13],
  [-190, 50, 3], [-300, 96, 1.2], [-392, 214, 1.2], [-352, -266, 1.4], [-272, -137, 1.4], [-640, -128, 13], [-928, 18, 11.8], [-1000, -40, 1.2], [-760, 140, 1.2], [-1090, -790, 1.4],
  [-1000, -870, 1.4], [-1190, -860, 1.4], [-470, -480, 11.8], [-300, -470, 13], [-560, -640, 1.4], [-640, -520, 1.4], [596, 96, 18.6], [652, 176, 11.8], [470, 330, 5.4], [742, 214, 1.2],
  [520, 560, 13], [500, 690, 1.2], [852, 250, 13], [560, -300, 1.4], [110, -392, 1.6], [28, -470, 1.6], [520, -420, 6.8], [470, -590, 2.2], [604, -476, 2.4], [1046, 862, 26.6],
  [930, 790, 11.8], [330, 1020, 1.4], [-520, 1010, 1.4], [-1060, 800, 1.4], [-1240, 1060, 1.4], [1092, -716, 11.8], [1010, -900, 1.4], [640, -1230, 1.4],
];

/** Peti di luar kemah: [x, z, isi kepeng, tambahan]. */
export const CHESTS: [number, number, number, string?][] = [
  [-236, 574, 15], [128, 214, 25], [-420, 60, 30], [-880, -60, 40], [-560, -560, 45, 'jamu'], [700, 250, 40], [596, 114, 50, 'nasi'], [520, -412, 120, 'jamu'], [430, -470, 60], [-1090, -776, 70],
  [340, 1026, 50], [708, 936, 45, 'jamu'], [-1246, 262, 60], [1232, 132, 60, 'nasi'], [-330, -1200, 70], [644, -1222, 70, 'jamu'], [-1050, 772, 80, 'nasi'], [1120, -650, 60], [210, -330, 55], [-250, -236, 45],
];

export const REGIONS: { name: string; x: number; z: number; r: number }[] = [
  { name: 'Kampung Muara', x: -172, z: 590, r: 105 },
  { name: 'Candi Purnama', x: 250, z: 130, r: 95 },
  { name: 'Sawah Tangga', x: -345, z: 150, r: 215 },
  { name: 'Danau Wening', x: -470, z: -480, r: 190 },
  { name: 'Padang Sabana', x: -740, z: -20, r: 300 },
  { name: 'Rimba Wanara', x: 580, z: 130, r: 270 },
  { name: 'Kawah Kala', x: 110, z: -470, r: 95 },
  { name: 'Lereng Gunung Kala', x: 110, z: -470, r: 420 },
  { name: 'Tanjung Selatan', x: 480, z: 600, r: 150 },
  { name: 'Pulau Mercu', x: 980, z: 830, r: 250 },
  { name: 'Pulau Naga', x: -1060, z: 800, r: 320 },
  { name: 'Pulau Kabut', x: 1090, z: -720, r: 330 },
  { name: 'Gugusan Karst', x: -1100, z: -860, r: 330 },
];

export const LOADTIPS = [
  'Lompat dari tempat tinggi, lalu tekan lompat lagi untuk membuka layangan.',
  'Tahan tombol serang setelah tebasan untuk serangan berputar.',
  'Cincin kejut Buto Kala bisa dilompati.',
  'Menghindar tepat sebelum terkena serangan akan melambatkan waktu.',
  'Kepulan asap api unggun ikut mengangkat layanganmu.',
  'Perahu ada di beberapa pantai. Cari tandanya di peta.',
  'Riak yang berputar di air menandai kawanan ikan. Arwana emas hanya keluar malam hari.',
];
