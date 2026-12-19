# Cat of Istanbul

A mobile game where you explore real Istanbul neighborhoods as a street cat, built on OpenStreetMap data.

Gerçek İstanbul semtlerinde sokak kedisi olarak gezdiğin, OpenStreetMap verisiyle hazırlanmış bir mobil oyun. React Native (Expo) ile iOS ve Android için yazıldı. Oyun 3D: three.js ile expo-gl üzerinde çiziliyor; menüler Skia ile.

| Kadıköy'de cadde | Üsküdar'dan Boğaz | Boğaz Köprüsü |
|---|---|---|
| ![Asfalt cadde, yaya geçidi ve trafik ışığı](docs/screenshots/3d-10-cadde.png) | ![Boğaz, köprü ve iz bırakan gemi](docs/screenshots/3d-11-bogaz.png) | ![Boğaz Köprüsü ve vapurlar](docs/screenshots/3d-12-kopru.png) |

| Galata Kulesi | Kız Kulesi | Boğaz yukarıdan |
|---|---|---|
| ![Taş dokulu Galata Kulesi, korkuluk ve kurşun külah](docs/screenshots/3d-14-galata.png) | ![Adacığıyla Kız Kulesi](docs/screenshots/3d-15-kiz-kulesi.png) | ![Kıyı şeridi, Kız Kulesi ve köprü](docs/screenshots/3d-16-bogaz-yukaridan.png) |

| Balat yukarıdan | Haliç | Fethiye Camii |
|---|---|---|
| ![Balat'a yukarıdan bakış](docs/screenshots/3d-13-balat-yukaridan.png) | ![Haliç](docs/screenshots/3d-2-halic.png) | ![Fethiye Camii](docs/screenshots/3d-3-fethiye.png) |

| Hikâye | Kartpostal | Duvarın üstünde |
|---|---|---|
| ![Melek Teyze ile konuşma](docs/screenshots/3d-4-hikaye.png) | ![Balat kartpostalı](docs/screenshots/3d-5-kartpostal.png) | ![Duvara çıkmış kedi](docs/screenshots/3d-6-duvar.png) |

| Sarmaşığa tırmanma | Çatıda | Çatıdan çatıya |
|---|---|---|
| ![Duvardaki sarmaşığa tırmanan kedi](docs/screenshots/3d-17-sarmasik.png) | ![Kiremit çatıda kedi ve çatıdaki balık](docs/screenshots/3d-18-cati.png) | ![Çatıdan çatıya zıplayan kedi](docs/screenshots/3d-19-zipla.png) |

| Harita | Mahalleli | Arabalar |
|---|---|---|
| ![Yukarıdan Balat haritası](docs/screenshots/3d-7-harita.png) | ![Mahalleliler](docs/screenshots/3d-8-mahalleli.png) | ![Çizgi film tarzı arabalar](docs/screenshots/3d-9-arabalar.png) |

## Oyun

- Her semt, OpenStreetMap'ten alınmış gerçek sokaklar ve binalarla 3D olarak kurulur: kiremit çatılı, cumbalı, renkli sıvalı evler; kubbeli ve minareli camiler; Haliç, vapurlar, martılar ve gün batımı.
- Sokaklar haritadaki gibidir: gri asfalt yollar (ana caddelerde kesik şerit çizgisi), iki yanda bordürle yükseltilmiş kaldırımlar, taş döşeli yaya yolları ve meydanlar, merdivenli sokaklarda arnavut kaldırımı.
- Sokak hayatı: lambalar, çöp konteynerleri, kaldırım kenarına park etmiş arabalar, duvarlarda grafitiler; ana cadde kavşaklarında yaya geçitleri ve sırayla yanan trafik ışıkları. Arabalar kırmızıda ve öndeki arabanın arkasında durur.
- Zemin gerçek yükseklik verisiyle inip çıkar: Balat'ın, Cihangir'in yokuşları gerçek eğimindedir.
- Semtin dışında şehir ufka kadar sürer: semtin çevresindeki 26 km'lik alan gerçek araziyle kurulur. Boğaz, Haliç, Marmara ve karşı kıyılar gerçek yerlerindedir; uzakta Süleymaniye, Sultanahmet, Ayasofya, Çamlıca camileri, Galata ve Kız Kulesi, iki Boğaz köprüsü ve vapurlar görünür.
- Boğaz canlıdır: turkuaz su dalgalanıp akar; konteyner gemileri, vapurlar, yatlar ve motorbotlar arkalarında köpük izi bırakarak gidip gelir. Kıyılarda kum şeridi, sokaklarda ve parklarda binlerce ağaç (erguvanlar dahil) var; güneş binalara, ağaçlara ve kediye gölge düşürür.
- Simge yapılar gerçek renk ve dokusuyla modellenmiştir: taş örgülü, kemerli pencereli, korkuluklu ve kurşun külahlı Galata Kulesi; adacığı, kayaları, kubbesi ve bayrağıyla Kız Kulesi.
- İnsanlar ve arabalar animasyon filmi tarzındadır: gerçek oranlı, yumuşak hatlarla yontulmuş mahalleliler (kıyafet, saç, şapka, başörtüsü, yüz ayrıntıları ve göz kırpma); yuvarlak, renkli arabalar.
- Sokak cepheleri yaşar: demir balkonlar, çiçek saksıları, klimalar, çizgili dükkân tenteleri, kapı önü saksıları, sokaklar arası çamaşır ipleri ve sarkan elektrik kabloları.
- Kamera kedinin arkasından takip eder ve sadece sen çevirince döner: ekranın solunda sürükleyerek yürünür, sağında sürükleyerek etrafa bakılır. **KOŞ** bir anahtardır: bir dokunuşla koşmaya başlarsın, bir daha dokununca yürürsün. Telefon tarayıcısında oynarken sayfa kaymaz, yakınlaşmaz.
- Sesler: miyav, balık, zıplama, köpek havlaması, araba kornası, dostluk, keşif ve kartpostal sesleri; arkada dalga ve martı sesi ile hicaz makamında ud ve def ezgisi. Üstteki ♪ düğmesi sesi açıp kapatır. Seslerin hepsi kodla üretilir.
- Kedi gibi davranırsın: **ZIPLA** ile sokak kenarındaki kasaların, alçak duvarların, bankların, çöp konteynerlerinin ve park etmiş arabaların (kaput, tavan, bagaj) üstüne çıkarsın. Yüksekteyken köpekler yetişemez, arabalar çarpamaz; kasa yığınlarının tepesinde bonus balık bekler. Durunca kedi oturur, patisini yalar, sonra yatar. **miyav** mahalleliyi yanına çağırır, ama yakında uyuyan köpeği de uyandırır.
- **Çatı parkuru:** sokak duvarlarındaki yağmur borularına ve sarmaşıklara doğru yürüyünce kedi tırmanır (yakındaki tırmanma yeri küçük bir okla işaretlenir); tepede çatıya geçer. Kiremit çatılarda yürünür, koşup zıplayarak dar sokakların üstünden karşı çatıya atlanır; bir kat yüksekteki çatının kenarına zıplayınca kedi pençeleriyle tutunup çıkar. Çatılarda ekstra puanlı balıklar bekler; yukarıdayken köpekler peşini bırakır. Yüksekten atlayan kedi dört ayak üstüne düşer.
- **Harita** düğmesi kamerayı semtin tepesine kaldırır (kuzey yukarıda): sen, hedef, hikâyedeki kişiler, bulunan ve bulunmayan kartpostal yerleri ve köpekler işaretlidir. Sürükleyerek gezilir, iki parmakla yakınlaşılır.
- Görevler: balık topla, mahalleliyle dost ol, gerçek yerleri keşfet (Kırmızı Mektep, Galata Kulesi, Kız Kulesi, Ayasofya…), kayıp yavruları yuvaya götür.
- Köpekler devriye gezer ya da uyur (yanından koşarsan uyanır); ana caddelerde araba trafiği var.
- Puan, süre ve hasarsız bitirme ile 1–3 yıldız; tecrübe puanıyla rütbe atlayıp yeni kediler açılır.

## Hikâye: Balat — "Fındık nerede?"

Melek Teyze'nin turuncu yavrusu Fındık kaybolmuştur. Kedi, mahallenin insanlarıyla konuşup ipuçlarını takip ederek gerçek yerlerden geçer: Fener Rum Lisesi (Kırmızı Mektep), Ahrida Sinagogu, Sveti Stefan (Demir Kilise), Fener İskelesi. Yol boyunca:

- Mahalleliyle konuşmalar (Melek Teyze, Niko, Rıza Reis): insan oranlı, yumuşak hatlı karakterler; kadınlarda kirpik, ruj ve allık, renkli ayakkabılar.
- Her yerde o yer hakkında gerçek bilgiler veren bir **kartpostal**; ana yolun dışındaki yerlerde (Fethiye Camii, Rum Patrikhanesi, Yanbol Sinagogu, Surp Hireşdagabet) gezerek bulunan ek kartpostallar. Toplam 9 kart.
- İpucu ve yön oku yalnızca **?** düğmesine basınca ya da uzun süre ilerlenmezse görünür; yol kendin bulunur.
- Uyuyan köpeği uyandırmadan geçersen "Sessiz pati" bonusu.
- Sonunda bulduğun kartlardan sorulan kısa bir **bilgi yarışması**, ardından puan ve yıldızlar. Sıradaki semt açılır; istersen Balat'ta kalıp **serbest gezintiye** devam edip kaçırdığın kartpostalları ararsın.
- Bulunan kartpostallar ana ekrandaki **İstanbul Defteri**'nde saklanır.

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

Tarayıcıda W/S ve yukarı/aşağı okları ile ileri-geri, A/D ile yana yürünür; sol/sağ oklar (veya Q/E) kamerayı çevirir. Shift ile koşulur, boşluk ile zıplanır, V ile miyavlanır, M haritayı açar, Esc ile durdurulur.

## Proje yapısı

```
App.tsx                  ekranlar arası geçiş, ilerleme kaydı
src/game/levels.ts       semtler, görevler, rütbeler, kediler
src/game/world.ts        harita verisini okuma, çarpışma ızgarası, kaldırımlar, yükseklik, yol bulma
src/game/furniture.ts    sokak eşyaları: lambalar, konteynerler, park etmiş arabalar, trafik ışıkları, yaya geçitleri
src/game/engine.ts       oyun kuralları (kedi, zıplama, tırmanma, köpekler, arabalar, görevler, hikâye adımları, puan)
src/game/roofs.ts        çatı yükseklikleri, tırmanılan borular ve sarmaşıklar (oyun ve 3D şehir ortak kullanır)
src/game/story.ts        hikâyeler, kartpostallar ve yarışma soruları
src/three/city.ts        3D şehir: binalar, çatılar, cumbalar, camiler, yollar, kaldırımlar, sokak eşyaları, su, ağaçlar
src/three/far.ts         semtin dışındaki şehir: arazi, deniz, uzak evler, camiler, kuleler, köprüler, gemiler
src/three/carshape.ts    yuvarlak çizgi film arabası (hareket eden ve park etmiş arabalar için)
src/three/landmarks.ts   dokulu Galata Kulesi ve Kız Kulesi modelleri
src/three/streetlife.ts  cephe ayrıntıları: balkonlar, saksılar, klimalar, tenteler, çamaşır ipleri, kablolar
src/three/textures.ts    cephe, kiremit, asfalt, kaldırım ve grafiti dokuları (kodla üretilir)
src/three/sculpt.ts      yumuşak hatlı karakterler için kil gibi yontma (mesafe alanı + yüzey ağı)
src/three/props.ts       kedi (pozlarıyla), köpek, mahalleli, kasa/duvar/bank, balık, araba, vapur, martı modelleri
src/three/stage.ts       gökyüzü, ışık, takip kamerası, harita kamerası, hareketli nesneler
src/screens/Game3DScreen.tsx  3D oyun ekranı, dokunmatik kontroller, konuşma, kartpostal, yarışma, harita
src/screens/NotebookScreen.tsx  İstanbul Defteri: bulunan kartpostallar
src/sound.ts             ses efektleri, ortam sesi ve müzik (expo-audio), ses açma/kapama
src/game/scene.ts, render.ts, sprites.ts  eski 2D izometrik çizim (ana ekran ve harita kartları)
src/screens/             ana ekran, semtler, oyun ekranları
tools/osm2game.py        .osm dosyasını oyun haritasına (assets/maps/*.json) çevirir: binalar, yollar, kaldırımlar
tools/elevation.py       semtin yükseklik verisini ekler (8 m aralıkla)
tools/region.py          semtin çevresindeki 26 km'lik araziyi ve denizi ekler (100 m aralıkla)
tools/sounds.py          oyunun seslerini ve müziğini üretir (assets/sounds)
data/osm/                OpenStreetMap'ten indirilen ham veriler
```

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

Yükseklik verisi / Elevation data: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen, AWS Open Data); kaynakları ve atıfları [burada](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
