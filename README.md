# Cat of Istanbul

A mobile game where you explore real Istanbul neighborhoods as a street cat, built on OpenStreetMap data.

Gerçek İstanbul semtlerinde sokak kedisi olarak gezdiğin, OpenStreetMap verisiyle hazırlanmış bir mobil oyun. React Native (Expo) ile iOS ve Android için yazıldı; çizimler Skia ile yapılıyor.

| Ana ekran | Semtler | Balat | Sultanahmet |
|---|---|---|---|
| ![Ana ekran](docs/screenshots/1-ana-ekran.png) | ![Semtler](docs/screenshots/2-semtler.png) | ![Balat](docs/screenshots/4-balat.png) | ![Sultanahmet](docs/screenshots/5-sultanahmet.png) |

## Oyun

- Her semt, OpenStreetMap'ten alınmış gerçek sokaklar ve binalarla izometrik olarak çizilir.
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

Tarayıcıda yön tuşları (veya WASD) ile yürünür, Shift ile koşulur, Esc ile durdurulur.

## Proje yapısı

```
App.tsx                  ekranlar arası geçiş, ilerleme kaydı
src/game/levels.ts       semtler, görevler, rütbeler, kediler
src/game/world.ts        harita verisini okuma, çarpışma ızgarası, yol bulma
src/game/engine.ts       oyun kuralları (kedi, köpekler, arabalar, görevler, puan)
src/game/scene.ts        izometrik binalar, kubbeler, minareler, zemin parçaları
src/game/render.ts       her karenin çizimi
src/game/sprites.ts      kedi, köpek, mahalleli, balık çizimleri
src/screens/             ana ekran, semtler, oyun ekranı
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
