import type { FriendType } from './engine';

// Story chapters: a chain of steps through real places, the people met on the way,
// postcards that teach something about each place, and a short quiz at the end.
// Facts marked "anlatılır" / "söylenir" are local lore rather than settled history.

export interface Line { who: string; text: string } // who '' = narrator
export interface Npc { name: string; type: FriendType }

export type StepKind = 'talk' | 'goto' | 'pickup' | 'collect' | 'kitten' | 'deliver';
export interface StepDef {
  kind: StepKind;
  goal: string; // the short line at the top of the screen
  hint: string; // a clue in words, before the arrow is shown
  place: string; // a name in the map data, or 'start'
  npc?: Npc; // talk / deliver: who stands there
  count?: number; // collect: how many
  dog?: boolean; // a dog sleeps close to the place
  say?: Line[]; // shown when the step is done
  card?: string; // postcard given when the step is done
  points?: number;
}

export interface StoryDef {
  title: string;
  premise: string;
  kitten: string; // name of the lost kitten
  steps: StepDef[];
  side: { place: string; card: string }[]; // postcards found by wandering
  quiz: string[]; // card ids that have a question, in order of preference
}

export interface Card { id: string; title: string; where: string; district: string; facts: string[] }
export interface Question { card: string; q: string; right: string; wrong: string[]; options?: string[] }

export const CARDS: Record<string, Card> = {
  balat: {
    id: 'balat', title: 'Balat', where: 'Haliç kıyısı', district: 'Balat',
    facts: [
      'Balat ve Fener; Rum, Yahudi, Ermeni ve Müslüman ailelerin yüzyıllarca komşu olarak yaşadığı semtlerdir.',
      'Yokuşlu sokaklardaki cumbalı, renkli evler semtin simgesidir.',
      "2000'lerde buradaki birçok tarihi ev, Avrupa Birliği destekli bir programla onarıldı.",
    ],
  },
  'kirmizi-mektep': {
    id: 'kirmizi-mektep', title: 'Kırmızı Mektep', where: 'Fener Rum Lisesi', district: 'Balat',
    facts: [
      "Asıl adı Fener Rum Lisesi'dir; kökleri 15. yüzyıla, İstanbul'un fethinin hemen sonrasına uzanır.",
      "Bugünkü binası 1880'lerin başında yapıldı; kırmızı tuğlaları yüzünden halk ona Kırmızı Mektep der.",
      "Tuğlalarının Marsilya'dan getirildiği anlatılır.",
    ],
  },
  ahrida: {
    id: 'ahrida', title: 'Ahrida Sinagogu', where: 'Balat', district: 'Balat',
    facts: [
      "Kökeni 15. yüzyıla uzanır; İstanbul'un en eski sinagoglarından biridir.",
      "Adını, bugün Kuzey Makedonya'da bulunan Ohri kentinden gelen cemaatten alır.",
      "Ortadaki kürsü bir gemi pruvası biçimindedir; Nuh'un gemisini andırdığı söylenir.",
    ],
  },
  'demir-kilise': {
    id: 'demir-kilise', title: 'Demir Kilise', where: 'Sveti Stefan Bulgar Kilisesi', district: 'Balat',
    facts: [
      'Neredeyse tamamı dökme demirden yapılmış, dünyada çok az örneği olan kiliselerdendir.',
      "Parçaları Viyana'da üretildi, Tuna ve Karadeniz yoluyla gemiyle getirildi; kilise 1898'de açıldı.",
      "Uzun bir onarımın ardından 2018'de yeniden ziyarete açıldı.",
    ],
  },
  halic: {
    id: 'halic', title: 'Haliç', where: 'Fener İskelesi', district: 'Balat',
    facts: [
      'Haliç, tarihi yarımadayı Beyoğlu yakasından ayıran, boynuz biçimli doğal bir limandır.',
      'Bizans döneminde girişi, düşman gemilerini durdurmak için kalın bir zincirle kapatılırdı.',
      'Haliç vapurları bugün de Fener ve Balat iskelelerine uğrar.',
    ],
  },
  fethiye: {
    id: 'fethiye', title: 'Fethiye Camii', where: 'Çarşamba', district: 'Balat',
    facts: [
      "Bizans döneminde Pammakaristos Manastırı'nın kilisesiydi.",
      'Fetihten sonra bir süre Rum Ortodoks Patrikhanesi olarak kullanıldı.',
      "1591'de camiye çevrildi; yan şapelindeki mozaikler bugün müze olarak gezilebilir.",
    ],
  },
  patrikhane: {
    id: 'patrikhane', title: 'Rum Patrikhanesi', where: 'Fener', district: 'Balat',
    facts: [
      "Fener, 1601'den beri Rum Ortodoks Patrikhanesi'ne ev sahipliği yapar.",
      "Patrikhanenin kilisesi Aya Yorgi Kilisesi'dir.",
    ],
  },
  yanbol: {
    id: 'yanbol', title: 'Yanbol Sinagogu', where: 'Balat', district: 'Balat',
    facts: [
      "Adını, Bulgaristan'daki Yambol kentinden gelen cemaatten alır.",
      "Balat bir zamanlar İstanbul'un en kalabalık Yahudi mahallelerinden biriydi.",
    ],
  },
  hresdagabet: {
    id: 'hresdagabet', title: 'Surp Hreşdagabet Kilisesi', where: 'Balat', district: 'Balat',
    facts: [
      "Adı Ermenicede 'Kutsal Başmelekler' anlamına gelir.",
      'Bahçesindeki ayazması, yani kutsal su kaynağı ile bilinir; farklı inançlardan insanlar da ziyaret eder.',
    ],
  },
};

export const QUESTIONS: Record<string, Question> = {
  'demir-kilise': { card: 'demir-kilise', q: "Demir Kilise'nin parçaları nerede üretildi?", right: 'Viyana', wrong: ['Venedik', 'Selanik'] },
  ahrida: { card: 'ahrida', q: 'Ahrida Sinagogu adını nereden alır?', right: 'Ohri kentinden', wrong: ['Bir gemiden', 'Kurucusunun adından'] },
  'kirmizi-mektep': { card: 'kirmizi-mektep', q: "Kırmızı Mektep'e bu adı ne kazandırmış?", right: 'Kırmızı tuğlaları', wrong: ['Kırmızı kapısı', 'Öğrencilerin üniforması'] },
  halic: { card: 'halic', q: "Bizans döneminde Haliç'in girişi nasıl kapatılırdı?", right: 'Kalın bir zincirle', wrong: ['Bir köprüyle', 'Bir surla'] },
  fethiye: { card: 'fethiye', q: 'Fethiye Camii Bizans döneminde neydi?', right: 'Bir manastır kilisesi', wrong: ['Bir saray', 'Bir hamam'] },
};

const MELEK: Npc = { name: 'Melek Teyze', type: 'teyze' };
const NIKO: Npc = { name: 'Niko', type: 'cocuk' };
const RIZA: Npc = { name: 'Rıza Reis', type: 'balikci' };

export const STORIES: Record<string, StoryDef> = {
  balat: {
    title: 'Fındık nerede?',
    premise: "Melek Teyze'nin yavrusu Fındık sabahtan beri kayıp. İpuçlarını takip et, Balat'ı baştan sona dolaş ve Fındık'ı evine götür.",
    kitten: 'Fındık',
    steps: [
      {
        kind: 'talk', place: 'start', npc: MELEK,
        goal: "Melek Teyze'yle konuş", hint: 'Merdivenlerin dibinde seni bekliyor.',
        say: [
          { who: 'Melek Teyze', text: "Ah pisicik, iyi ki geldin! Fındık'ım sabahtan beri yok." },
          { who: 'Melek Teyze', text: 'Turuncu, minicik bir yavru. Boynunda kırmızı bir kurdele var.' },
          { who: 'Melek Teyze', text: 'En son yokuşun tepesindeki kırmızı okulun oralardaydı. Bir bakar mısın?' },
        ],
        card: 'balat',
      },
      {
        kind: 'talk', place: 'Fener Rum Lisesi', npc: NIKO,
        goal: "Kırmızı Mektep'e çık", hint: 'Yokuşun tepesinde, tuğlaları kırmızı bir okul.',
        say: [
          { who: 'Niko', text: 'Turuncu bir yavru mu? Teneffüste gördüm, kuşları kovalıyordu!' },
          { who: 'Niko', text: "Batıya, Ahrida Sinagogu'na doğru koştu. Sokakları takip et, kaybolma!" },
        ],
        card: 'kirmizi-mektep',
      },
      {
        kind: 'pickup', place: 'Ahrida Sinagogu',
        goal: "Ahrida Sinagogu'na git", hint: 'Batıda, eski bir sinagogun önünde kırmızı bir şey parlıyor.',
        say: [
          { who: '', text: "Kapının önünde kırmızı bir kurdele… Fındık'ın kurdelesi bu!" },
          { who: '', text: 'Kurdelede deniz kokusu var. Fındık kıyıya inmiş olmalı.' },
        ],
        card: 'ahrida',
      },
      {
        kind: 'goto', place: 'Sveti Stefan', dog: true,
        goal: "Kıyıdan Demir Kilise'ye git", hint: 'Kıyıdaki gri, demirden kilise. Bahçede bir köpek uyuyor; koşma!',
        say: [{ who: '', text: 'Kıyıdan martı sesleri geliyor. İskele buradan çok uzak değil.' }],
        card: 'demir-kilise',
      },
      {
        kind: 'talk', place: 'Fener İskelesi', npc: RIZA,
        goal: "Fener İskelesi'ne git", hint: 'Doğuda, vapurların yanaştığı iskele.',
        say: [
          { who: 'Rıza Reis', text: 'Turuncu yavru mu? Gördüm gördüm… ama önce senden bir iyilik isteyeceğim.' },
          { who: 'Rıza Reis', text: 'Martılar kovamı devirdi, balıklar iskelenin çevresine saçıldı. Üçünü bana getirirsen anlatırım.' },
        ],
        card: 'halic',
      },
      {
        kind: 'collect', place: 'Fener İskelesi', count: 3,
        goal: "Rıza Reis'in balıklarını topla", hint: 'Balıklar iskelenin çevresine saçıldı.',
      },
      {
        kind: 'talk', place: 'Fener İskelesi', npc: RIZA, points: 150,
        goal: "Balıkları Rıza Reis'e götür", hint: 'Rıza Reis iskelede bekliyor.',
        say: [
          { who: 'Rıza Reis', text: 'Aferin sana! Birini de sen ye bakalım.' },
          { who: 'Rıza Reis', text: 'Yavru, rıhtımdaki halatların arasına saklandı. Vapur düdüğünden korktu herhalde.' },
        ],
      },
      {
        kind: 'kitten', place: 'Fener İskelesi',
        goal: "Fındık'ı bul", hint: 'Rıhtımda, halatların arasında.',
        say: [
          { who: 'Fındık', text: 'Miyav!' },
          { who: '', text: "Fındık peşine takıldı. Onu Melek Teyze'ye götür; arabalara dikkat!" },
        ],
      },
      {
        kind: 'deliver', place: 'start', npc: MELEK, points: 200,
        goal: "Fındık'ı Melek Teyze'ye götür", hint: 'Renkli Merdivenler, geldiğin yoldan geri.',
        say: [
          { who: 'Melek Teyze', text: "Fındık'ım! Kuzum benim, nerelerdeydin?" },
          { who: 'Melek Teyze', text: "Bütün Balat'ı dolaştın benim için. Gel bakalım, sana sütlü ekmek var." },
        ],
      },
    ],
    side: [
      { place: 'Fethiye Camii', card: 'fethiye' },
      { place: 'Rum Ortodoks Patrikhanesi', card: 'patrikhane' },
      { place: 'Yanbol Sinagogu', card: 'yanbol' },
      { place: 'Surp Hireşdagabet', card: 'hresdagabet' },
    ],
    quiz: ['demir-kilise', 'ahrida', 'kirmizi-mektep', 'halic', 'fethiye'],
  },
};

// every postcard of a district, story ones first, for the notebook
export function cardsOf(levelId: string): string[] {
  const s = STORIES[levelId];
  if (!s) return [];
  return [...s.steps.map((st) => st.card).filter((c): c is string => !!c), ...s.side.map((x) => x.card)];
}
