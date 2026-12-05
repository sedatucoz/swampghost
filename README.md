# Swamp Ghost — Level 1–20 Oynanabilir Sürüm & Android APK Projesi

Bataklığın içinden yükselen hayaletleri dokunarak yakaladığın, mobil öncelikli 2D refleks oyunu.

## Sürüm Kapsamı (v1.0 — Level 1–20)

- **Level 1–9 (İlk Hayalet Grubu):** Normal, Küçük, Hızlı, Uzun ve Şişman Hayalet sırayla açılır.
- **Level 10 Boss:** Nadir Hayalet Boss (50 vuruş, saldırı başına +1 kaçan hayalet).
- **Level 11–19 (İkinci Hayalet Grubu):** Bilgin, Korkunç, Ateşli, Şakacı ve Zengin Hayalet sırayla açılır, derinlikten ön plana yaklaşma mekaniği ve özel davranışlarla gelir.
- **Level 20 Final Boss:** Dev Hayalet Boss (100 vuruş). Normal oyuncularda Level 20 tamamlandığında **Level 20 Tamamlandı** bitiş ekranı gösterilir.
- **Level 21–50 (Gelecek Güncellemeler İçin Korunuyor):** Tüm Level 21–50 konfigürasyonları, Boss'ları (Level 30/40/50) ve EXP tabloları kaynak kodda korunmaktadır ve yalnızca izole **Admin Test Paneli** üzerinden test edilebilir.
- **2× Hayalet Çıkış Sıklığı (Level 1–20):** Bebek, Çocuk, Ergen, Yetişkin ve Usta zorluklarının tamamında normal hayalet spawn aralıkları tek seferlik olarak yarıya indirilmiş, eşzamanlı limitler mobil akıcılık korunarak dengelenmiştir (Level 10 ve 20 Boss savaşları hariç).

## Kurulum ve Geliştirme

Gereksinimler: **Node.js 20+ veya 22+**

```bash
npm install
npm run dev
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde çalışır.

## Doğrulama ve Build

```bash
# TypeScript tip kontrolü
npm run lint

# Üretim web derlemesi (dist/)
npm run build

# Temel oyun mekanik testleri
npx tsx --test \
  src/game/releaseLevel20AndDoubleSpawn.test.ts \
  src/game/spawnExpRetreatDifficulty.test.ts \
  src/game/level11To19SizingAndDepth.test.ts \
  src/game/level11To20Expansion.test.ts \
  src/game/level20DevBoss.test.ts \
  src/game/levelNotificationsAndMirror.test.ts \
  src/game/difficultyExpTargets.test.ts \
  src/game/adminPanelAndSecurity.test.ts \
  src/game/threeLivesAndScenery.test.ts
```

## GitHub'a Aktarma

Bu proje temiz bir yerel Git deposu olarak hazırlanmıştır. Kendi GitHub deponuza aktarmak için:

```bash
git branch -M main
git remote add origin https://github.com/<KULLANICI_ADINIZ>/swamp-ghost.git
git push -u origin main
```

## Android APK Alma

Proje **Capacitor 7** (`com.swampghost.game`) ile Android projesi (`android/`) ve özel Swamp Ghost uygulama ikonları hazır olarak yapılandırılmıştır. Tüm oyun görselleri ve ses sistemi çevrimdışı çalışacak şekilde `dist/` içine paketlenir.

### Seçenek 1 — GitHub Actions ile Tek Tıkla APK (Önerilen)

1. Projeyi GitHub deponuza push edin.
2. GitHub reposunda **Actions → Build Swamp Ghost Android APK** iş akışını açın (push sonrası otomatik başlar veya **Run workflow** ile elle tetiklenebilir).
3. İş akışı tamamlandığında **Artifacts** bölümünden `swamp-ghost-debug-apk` dosyasını indirin.
4. İndirilen `app-debug.apk` dosyasını Android telefonunuza aktarıp kurun (Bilinmeyen kaynaklardan kurulum izni gerekir).

### Seçenek 2 — Yerel Bilgisayarda Debug APK Derleme

Gereksinimler: **JDK 21** ve **Android SDK** (`ANDROID_HOME` tanımlı veya Android Studio kurulu).

```bash
# 1. Web derlemesini üret ve Android projesine eşitle
npm run android:sync

# 2. Kurulabilir Debug APK üret
cd android
./gradlew assembleDebug
```

Çıktı dosyası:
`android/app/build/outputs/apk/debug/app-debug.apk`

### İmzalı Release APK / Play Store Hazırlığı (İsteğe Bağlı)

Release APK veya `.aab` için kendi güvenli keystore dosyanızı oluşturun (keystore ve parolaları **asla** Git deposuna eklemeyin):

```bash
keytool -genkey -v -keystore swamp-ghost-release.keystore \
  -alias swampghost -keyalg RSA -keysize 2048 -validity 10000
```

Ardından Android Studio'da `android/` klasörünü açıp **Build → Generate Signed Bundle / APK** akışını kullanarak imzalı `release` APK veya AAB üretebilirsiniz.
