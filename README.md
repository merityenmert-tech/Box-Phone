# BoxPhone 2.0 — tek başına sanal makine uygulaması

Termux ve QEMU gerekmez. Emülatör (v86) APK'nın içindedir ve tamamen çevrimdışı çalışır.

## Özellikler
- ISO / disket / disk imajı seçip başlatma (imajlar uygulamanın içine kaydedilir)
- Birden çok sanal makine listesi, RAM ayarı (32–512 MB)
- DUMAN OS 0.22.0 ISO'su yerleşik
- Ekran klavyesi (Esc, Tab, Ctrl, oklar), fiziksel klavye desteği
- Seri konsol ve "klavye→seri" modu
- Duraklat / devam / sıfırla

## APK'yı derleme (GitHub)
1. Bu klasörün içeriğini GitHub'da yeni bir depoya yükleyin (`.github` klasörü dahil).
2. Actions sekmesi → "Build BoxPhone APK" kendiliğinden çalışır (veya "Run workflow").
3. Bitince depodaki **Releases** bölümünden `BoxPhone.apk` dosyasını indirin.

## Güncelleme sorunu olmaması için
- Her derleme **aynı imza anahtarıyla** imzalanır (`boxphone-release.jks`; kendi anahtarınızı
  secret olarak eklerseniz onu kullanır: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
  Birini seçin ve hep onu kullanın; anahtar değişirse telefon güncellemeyi reddeder.
- `versionCode` her derlemede otomatik artar.
- Eski (debug imzalı) BoxPhone'u **bir kez** kaldırmanız gerekir; imzası farklı olduğu için üstüne kurulamaz.

## Notlar
- v86 dosyaları (libv86.js, v86.wasm, BIOS) derleme sırasında `scripts/fetch-v86.sh` ile indirilir.
- Emülasyon yazılımsaldır; tam hız beklemeyin.
