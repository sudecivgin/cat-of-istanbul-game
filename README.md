# Cat of Istanbul

A mobile game where you explore real Istanbul neighborhoods as a street cat, built on OpenStreetMap data.

Gerçek İstanbul semtlerinde sokak kedisi olarak gezdiğin, OpenStreetMap verisiyle hazırlanmış bir mobil oyun. React Native (Expo) ile iOS ve Android için yazıldı. Oyun 3D: three.js ile expo-gl üzerinde çiziliyor; menüler Skia ile.

| Kadıköy'de cadde | Üsküdar'dan Boğaz | Boğaz Köprüsü | Galata Kulesi |
|---|---|---|---|
| <img src="docs/screenshots/3d-10-cadde.png" width="190" alt="Asfalt cadde, yaya geçidi ve trafik ışığı"> | <img src="docs/screenshots/3d-11-bogaz.png" width="190" alt="Boğaz, köprü ve iz bırakan gemi"> | <img src="docs/screenshots/3d-12-kopru.png" width="190" alt="Boğaz Köprüsü ve vapurlar"> | <img src="docs/screenshots/3d-14-galata.png" width="190" alt="Taş dokulu Galata Kulesi, korkuluk ve kurşun külah"> |

| Kız Kulesi | Boğaz yukarıdan | Balat yukarıdan | Haliç |
|---|---|---|---|
| <img src="docs/screenshots/3d-15-kiz-kulesi.png" width="190" alt="Adacığıyla Kız Kulesi"> | <img src="docs/screenshots/3d-16-bogaz-yukaridan.png" width="190" alt="Kıyı şeridi, Kız Kulesi ve köprü"> | <img src="docs/screenshots/3d-13-balat-yukaridan.png" width="190" alt="Balat'a yukarıdan bakış"> | <img src="docs/screenshots/3d-2-halic.png" width="190" alt="Çatıdan Haliç manzarası"> |

| Fethiye Camii | Hikâye | Kartpostal | Duvarın üstünde |
|---|---|---|---|
| <img src="docs/screenshots/3d-3-fethiye.png" width="190" alt="Çatıdan Fethiye Camii"> | <img src="docs/screenshots/3d-4-hikaye.png" width="190" alt="Melek Abla ile konuşma"> | <img src="docs/screenshots/3d-5-kartpostal.png" width="190" alt="Balat kartpostalı"> | <img src="docs/screenshots/3d-6-duvar.png" width="190" alt="Duvara çıkmış kedi"> |

| Sarmaşığa tırmanma | Çatıda | Çatıdan çatıya | Harita |
|---|---|---|---|
| <img src="docs/screenshots/3d-17-sarmasik.png" width="190" alt="Duvardaki sarmaşığa tırmanan kedi"> | <img src="docs/screenshots/3d-18-cati.png" width="190" alt="Kiremit çatıda kedi ve çatıdaki balık"> | <img src="docs/screenshots/3d-19-zipla.png" width="190" alt="Çatıdan çatıya zıplayan kedi"> | <img src="docs/screenshots/3d-7-harita.png" width="190" alt="Yukarıdan Balat haritası"> |

| Mama veren abla | Sevmeye koşan abla | Sepet sarkıtan komşu | Ağzında ekmek |
|---|---|---|---|
| <img src="docs/screenshots/3d-20-mama.png" width="190" alt="Kediye mama vermeye gelen abla"> | <img src="docs/screenshots/3d-21-sevgi.png" width="190" alt="Kediyi sevmek için peşinden koşan abla"> | <img src="docs/screenshots/3d-22-sepet.png" width="190" alt="Pencereden sepet sarkıtan komşu"> | <img src="docs/screenshots/3d-23-ekmek.png" width="190" alt="Ağzında ekmekle sepete giden kedi"> |

| Mahalleli | Arabalar |
|---|---|
| <img src="docs/screenshots/3d-8-mahalleli.png" width="190" alt="Mahalleliler"> | <img src="docs/screenshots/3d-9-arabalar.png" width="190" alt="Çizgi film tarzı arabalar"> |

## Oyun

| | |
|---|---|
| **Gerçek şehir** | Sokaklar, binalar ve yokuşlar OpenStreetMap ve yükseklik verisinden; çevrede 26 km'lik arazi, Boğaz, Haliç, köprüler |
| **Sokaklar** | Asfalt, bordürlü kaldırım, arnavut kaldırımı · lamba, konteyner, grafiti · trafik ışıkları, yaya geçitleri, park etmiş arabalar |
| **Cepheler** | Cumba, demir balkon, saksı, klima, dükkân tentesi, çamaşır ipi, elektrik kablosu |
| **Boğaz** | Dalgalanan su, köpük izi bırakan gemiler ve vapurlar, kıyı şeridi, binlerce ağaç, gölgeler |
| **Simge yapılar** | Dokulu Galata Kulesi ve Kız Kulesi; kubbeli, minareli camiler |
| **Mahalleli** | İskeletli, hazır animasyonlu karakterler (yürüme, konuşma, eğilip mama bırakma); saç, sakal, kıyafet ve ayakkabılar kişiye göre; kediye "pisi" diye seslenir |
| **Kedi** | Zıplar, tırmanır, çatıda koşar; durunca oturur, patisini yalar, yatar |
| **Ses** | Kodla üretilen efektler, dalga ve martı sesi, hicaz makamında ud ve def |

### Kontroller

| Telefon | Tarayıcı | |
|---|---|---|
| Ekranın solunda sürükle | W A S D, ↑ ↓ | Yürü |
| Ekranın sağında sürükle | ← → veya Q E | Etrafa bak |
| **KOŞ** (aç/kapa) | Shift | Koş |
| **ZIPLA** | Boşluk | Zıpla, kenara tutun |
| **miyav** | V | Mahalleliyi çağır (uyuyan köpeği uyandırabilir) |
| Harita düğmesi | M | Semte yukarıdan bak |
| ♪ | | Sesi aç/kapa |

Kamera sadece sen çevirince döner; telefon tarayıcısında sayfa kaymaz, yakınlaşmaz.

### Çatı parkuru

```mermaid
%%{init: {'themeVariables': {'fontSize': '10px'}, 'flowchart': {'nodeSpacing': 14, 'rankSpacing': 20, 'padding': 3, 'diagramPadding': 4, 'wrappingWidth': 120}}}%%
flowchart LR
  A["Sokak"] -->|"boruya ya da sarmaşığa yürü"| B["Tırmanma"]
  B -->|"tepeye var"| C["Çatı"]
  C -->|"koş + zıpla"| D["Karşı çatı"]
  C -->|"bir kat yükseğe zıpla"| E["Pençeyle tutunup çık"]
  C -->|"kenardan atla"| A
```

Yakındaki tırmanma yerini küçük bir ok gösterir. Kasalar, alçak duvarlar, banklar, konteynerler ve park etmiş arabalar da zıplayarak çıkılan yerlerdir.

### Yaşayan mahalle

| Mahalleli | Kediyi görünce |
|---|---|
| Teyze, abla, amca | Çoğu "Pisi pisi!" deyip eğilir, mama kabı bırakır: puan ve koşma gücü |
| Simitçi, balıkçı | Bazıları "Pişt!" diye tezgâhtan kovar |
| Kedisever abla | "Dur, bir seveyim!" diye peşinden koşar; yakalarsa sever, istersen kaç |
| Penceredeki komşu | Balkondan sepet sarkıtıp bir şey ister; götürünce sepeti çeker, aşağı mama atar |

Uzaktaki kişiler sade, yakındakiler ayrıntılı modelle çizilir; telefon yorulmaz.

### Görevler ve puan

| Görev | Nasıl |
|---|---|
| Balık | Sokaklarda topla; kasa tepesindekiler 2 kat, çatıdakiler 3 kat puan |
| Dost | Mahallelinin yanında biraz bekle |
| Keşif | Gerçek yerlere git: Kırmızı Mektep, Galata Kulesi, Kız Kulesi, Ayasofya… |
| Yavru | Kayıp yavruları yuvaya götür |
| Sepet | Pencereden sarkıtılan sepete istenen şeyi (ekmek, gazete, simit) ağzında götür, zıplayıp sepete bırak |

| Tehlike | Kaçış |
|---|---|
| Köpek | Devriye gezer ya da uyur; yükseğe çık, peşini bırakır |
| Araba | Ana caddelerde trafik; kırmızıda durur |

Puan, süre ve hasarsız bitirme ile 1–3 yıldız; tecrübe puanıyla rütbe atlanır, yeni kediler açılır.

## Hikâye: Balat — "Fındık nerede?"

Melek Abla'nın yavrusu Fındık kaybolmuştur:

```mermaid
%%{init: {'themeVariables': {'fontSize': '10px'}, 'flowchart': {'nodeSpacing': 14, 'rankSpacing': 20, 'padding': 3, 'diagramPadding': 4, 'wrappingWidth': 120}}}%%
flowchart TB
  subgraph y1 ["1. Yarı: ipuçları"]
    direction LR
    A["Renkli Merdivenler<br/>Melek Abla"] --> B["Kırmızı Mektep<br/>Eleni Öğretmen"] --> C["Ahrida Sinagogu<br/>kırmızı kurdele"] --> D["Demir Kilise<br/>uyuyan köpek"]
  end
  subgraph y2 ["2. Yarı: Fındık"]
    direction LR
    E["Fener İskelesi<br/>Rıza Reis'in 3 balığı"] --> F["Rıhtım<br/>Fındık'ı bul"] --> G["Melek Abla'ya<br/>götür"] --> H["Bilgi yarışması<br/>ve yıldızlar"]
  end
  y1 --> y2
```

- **9 kartpostal:** her durakta biri, gezerek bulunan 4 tane daha (Fethiye Camii, Rum Patrikhanesi, Yanbol Sinagogu, Surp Hireşdagabet). Hepsi ana ekrandaki **İstanbul Defteri**'nde saklanır.
- İpucu yalnızca **?** ile ya da uzun süre ilerlenmezse çıkar. Köpeği uyandırmadan geçmek "Sessiz pati" bonusu verir.
- Bitince sıradaki semt açılır; istersen Balat'ta serbest gezmeye devam edersin.

Diğer dört semt şimdilik klasik görevlerle oynanıyor; hikâyeleri sırada.

## Semtler

| # | Semt | Başlangıç | Keşfedilecek yerler | Veri |
|---|---|---|---|---|
| 1 | Balat | Renkli Merdivenler | Kırmızı Mektep, Demir Kilise, Fethiye Camii | `data/osm/balat.osm` |
| 2 | Cihangir | Firuzağa Camii | Masumiyet Müzesi, Cihangir Camii, Galata Kulesi | `data/osm/cihangir.osm` |
| 3 | Kadıköy | Kadıköy İskelesi | Kadife Sokak, Rıza Paşa Çeşmesi, Moda İngiliz Kilisesi | `data/osm/kadikoy.osm` |
| 4 | Üsküdar | Üsküdar İskelesi | Mihrimah Sultan Camii, Şemsi Paşa Camii, Kız Kulesi | `data/osm/uskudar.osm` |
| 5 | Sultanahmet | Sultan Ahmet Camii | Yılanlı Sütun, Yerebatan Sarnıcı, Ayasofya, Topkapı Sarayı | `data/osm/sultanahmet.osm` |

## Çalıştırma

```bash
npm install
```

```bash
npx expo start
```

iPhone veya Android telefonda **Expo Go** uygulamasıyla terminaldeki QR kodu okut. Bilgisayarda tarayıcıda denemek için:

```bash
npx expo start --web
```

Tarayıcıdaki tuşlar yukarıdaki kontroller tablosunda; Esc oyunu durdurur.

## Nasıl çalışır

```mermaid
%%{init: {'themeVariables': {'fontSize': '10px'}, 'flowchart': {'nodeSpacing': 14, 'rankSpacing': 20, 'padding': 3, 'diagramPadding': 4, 'wrappingWidth': 120}}}%%
flowchart LR
  O["OpenStreetMap (.osm)"] --> P["tools/osm2game.py"]
  T["Terrain Tiles"] --> E["tools/elevation.py<br/>tools/region.py"]
  P --> J["assets/maps/*.json"]
  E --> J
  J --> W["world.ts · roofs.ts<br/>ızgara, yükseklik, çatılar"]
  W --> G["engine.ts<br/>oyun kuralları"]
  W --> C["city.ts · far.ts<br/>3D şehir"]
  G --> S["stage.ts<br/>three.js + expo-gl"]
  C --> S
```

## Proje yapısı

| Yer | İçindekiler |
|---|---|
| `src/game/` | Oyun mantığı: `engine` (kurallar), `world` (harita, yükseklik), `roofs` (çatılar, borular), `furniture` (sokak eşyaları), `story` (hikâye, kartpostallar), `levels` (semtler, kediler); `scene`, `render`, `sprites` eski 2D çizim |
| `src/three/` | 3D çizim: `city` (semt), `far` (çevredeki şehir, Boğaz), `streetlife` (cepheler), `landmarks` (kuleler), `props` (kedi, araçlar, eşyalar), `people` (iskeletli mahalleli: görünüş, kıyafet, animasyon), `textures`, `stage` (kamera, ışık) |
| `App.tsx`, `src/screens/` | Ekranlar arası geçiş ve ilerleme kaydı; ana ekran, semtler, 3D oyun, İstanbul Defteri |
| `src/sound.ts` | Efektler, ortam sesi, müzik |
| `tools/` | Veri ve ses üretimi: `osm2game`, `elevation`, `region`, `sounds`; `people2game` (karakter paketlerini oyuna çevirir) |
| `data/osm/` | OpenStreetMap'ten indirilen ham veriler |
| `assets/` | Oyun haritaları, sesler; `people/` karakter gövdeleri, saçlar ve animasyonlar |

## Harita verisini yeniden üretme

```bash
pip install shapely pillow numpy
```

```bash
npm run maps
```

Yükseklik verisi internetten (AWS Terrain Tiles) indirilir ve `~/.cache/cat-of-istanbul-dem` klasöründe saklanır.

## Harita verisi / Map data

Harita verisi © [OpenStreetMap katkıda bulunanlar](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/) lisansı altında.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/).

Karakterler / Characters: [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html), [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) ve [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) — Quaternius, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Kıyafetler, ayakkabılar ve eşyalar oyun içinde eklenir.

Yükseklik verisi / Elevation data: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen, AWS Open Data); kaynakları ve atıfları [burada](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
