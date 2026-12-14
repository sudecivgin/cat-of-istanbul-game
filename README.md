# Cat of Istanbul

A mobile game where you explore real Istanbul neighborhoods as a street cat, built on OpenStreetMap data.

Gerçek İstanbul semtlerinde sokak kedisi olarak gezdiğin, OpenStreetMap verisiyle hazırlanmış bir mobil oyun. React Native (Expo) ile iOS ve Android için yazıldı. Oyun 3D: three.js ile expo-gl üzerinde çiziliyor; menüler Skia ile.

| Balat sokakları | Haliç | Fethiye Camii |
|---|---|---|
| ![Balat sokakları](docs/screenshots/3d-1-sokak.png) | ![Haliç](docs/screenshots/3d-2-halic.png) | ![Fethiye Camii](docs/screenshots/3d-3-fethiye.png) |

| Ana ekran | Semtler |
|---|---|
| ![Ana ekran](docs/screenshots/1-ana-ekran.png) | ![Semtler](docs/screenshots/2-semtler.png) |

## Oyun

- Her semt, OpenStreetMap'ten alınmış gerçek sokaklar ve binalarla 3D olarak kurulur: kiremit çatılı, cumbalı, renkli sıvalı evler; kubbeli ve minareli camiler; arnavut kaldırımı, Haliç, vapurlar, martılar ve gün batımı.
- Kamera kedinin arkasından takip eder. Ekranın solunda sürükleyerek yürünür, sağında sürükleyerek etrafa bakılır.
- Görevler: balık topla, mahalleliyle dost ol, gerçek yerleri keşfet (Kırmızı Mektep, Galata Kulesi, Kız Kulesi, Ayasofya…), kayıp yavruları yuvaya götür.
- Köpekler devriye gezer ya da uyur (yanından koşarsan uyanır); ana caddelerde araba trafiği var.
- Puan, süre ve hasarsız bitirme ile 1–3 yıldız; tecrübe puanıyla rütbe atlayıp yeni kediler açılır.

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

Tarayıcıda W/S ve yukarı/aşağı okları ile ileri-geri, A/D ile yana yürünür; sol/sağ oklar (veya Q/E) kamerayı çevirir. Shift ile koşulur, Esc ile durdurulur.

## Proje yapısı

```
App.tsx                  ekranlar arası geçiş, ilerleme kaydı
src/game/levels.ts       semtler, görevler, rütbeler, kediler
src/game/world.ts        harita verisini okuma, çarpışma ızgarası, yol bulma
src/game/engine.ts       oyun kuralları (kedi, köpekler, arabalar, görevler, puan)
src/three/city.ts        3D şehir: binalar, çatılar, cumbalar, camiler, zemin, su, ağaçlar
src/three/textures.ts    cephe, kiremit, kaldırım dokuları (kodla üretilir)
src/three/props.ts       kedi, köpek, mahalleli, balık, araba, vapur, martı modelleri
src/three/stage.ts       gökyüzü, ışık, takip kamerası, hareketli nesneler
src/screens/Game3DScreen.tsx  3D oyun ekranı ve dokunmatik kontroller
src/game/scene.ts, render.ts, sprites.ts  eski 2D izometrik çizim (ana ekran ve harita kartları)
src/screens/             ana ekran, semtler, oyun ekranları
tools/osm2game.py        .osm dosyasını oyun haritasına (assets/maps/*.json) çevirir
data/osm/                OpenStreetMap'ten indirilen ham veriler
```

## Harita verisini yeniden üretme

```bash
pip install shapely pillow numpy
```

```bash
npm run maps
```

## Harita verisi / Map data

Harita verisi © [OpenStreetMap katkıda bulunanlar](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/) lisansı altında.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/).
