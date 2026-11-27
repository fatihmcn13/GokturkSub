# 🐺 GokturkSub — Açık Kaynak Çift Altyazı, Dil Öğrenme & Neural Dublaj

> 🇹🇷 Türkçe | [🇬🇧 English README](README.en.md)

**YouTube, Netflix ve Amazon Prime Video** için geliştirilmiş; tamamen **ücretsiz, reklamsız ve açık kaynak** çift altyazı, etkileşimli dil öğrenme ve opsiyonel Neural Türkçe dublaj eklentisi.

<p align="center">
  <img src="https://github.com/user-attachments/assets/581295bc-22e4-4037-b921-0d7bd18d28b8" alt="GokturkSub — Çift Altyazı, Kelime Sözlüğü ve Canlı Transkript" width="100%" />
</p>

---

## 📸 Ekran Görüntüleri

<table>
  <tr>
    <td width="72%" align="center" valign="top">
      <img src="https://github.com/user-attachments/assets/81ecdfc1-57c6-4e64-8247-82eb9c397752" alt="Kelime Defteri ve Alıştırma Stüdyosu" width="100%" /><br/>
      <sub><b>Kelime Defteri &amp; Alıştırma Stüdyosu (SRS + 4 Mod)</b></sub>
    </td>
    <td width="28%" align="center" valign="top">
      <img src="https://github.com/user-attachments/assets/2d0628d9-f39a-4665-82e4-75609b36bbd4" alt="Hızlı Kontrol Popup Menüsü" width="100%" /><br/>
      <sub><b>Hızlı Ayarlar &amp; Seri Popup'ı</b></sub>
    </td>
  </tr>
</table>

---

## 💡 Neden GokturkSub?

Global video platformlarında ve piyasadaki popüler dil öğrenme eklentilerinde **Türkçe altyazı, Türkçe arayüz ve Türkçe dublaj** desteği çoğu zaman geri planda bırakılıyor ya da hiç sunulmuyor. Üstelik benzer araçların neredeyse tamamı dolar bazlı aylık aboneliklerle çalışıyor.

**GokturkSub**, tam olarak bu durumdan duyulan rahatsızlıkla, iki temel amaçla ortaya çıktı:
1. **Erişilebilirlik:** Yabancı içerikleri ücretsiz, kaliteli Türkçe altyazı ve isteğe bağlı **Microsoft Neural Türkçe dublaj** ile herkesin rahatça izleyebilmesi.
2. **İngilizce (ve Yabancı Dil) Öğrenme:** Sadece izlemekle kalmayıp; kelime kelime sözlük, kalıp/deyim yakalama, örnek cümleler, aralıklı tekrar (SRS) ve alıştırma modlarıyla video izlerken aktif olarak dil öğrenebilmek.

---

## 🤖 Nasıl Geliştirildi? (*Vibe Coding* & Açık Kaynak)

Bu proje, **yapay zeka destekli *vibe coding*** ile *"kendi ihtiyacımızı kendimiz çözelim, başkalarının da işine yarasın"* düşüncesiyle geliştirildi.

Ticari bir amaç gütmeden, **MIT lisansı ile %100 açık kaynak** olarak paylaşıyoruz. Kodu inceleyebilir, fork'layabilir, eksiklerini kapatabilir veya çok daha ileri bir seviyeye taşıyabilirsiniz.

---

## 🌐 Desteklenen Platformlar
- **YouTube** *(oynatıcı barında `GS` ve `≡` butonları, kelime bazlı zamanlama, tam cümle birleştirme)*
- **Netflix** *(TTML/DFXP altyazı yakalama + yüzen kontrol barı)*
- **Amazon Prime Video** *(TTML/WebVTT altyazı + yüzen kontrol barı)*

---

## ✨ Özellikler

### 🎬 İzleme & Çift Altyazı
- **Tam Cümle Birleştirme:** YouTube'un parçaladığı altyazıları noktalama işaretlerine göre tam cümleler halinde birleştirir; böylece hem cümle yarım kalmaz hem çeviri kalitesi ciddi ölçüde artar.
- **Bağımsız Altyazı Kontrolü:** İstersen çift altyazı, istersen **sadece Türkçe** (orijinali kapatıp), istersen sadece orijinal altyazı izleyebilirsin.
- **Konuşulan Kelime Vurgusu (Karaoke):** Hem üst hem alt satırda o an söylenen kelimeyi canlı vurgular.
- **Oynatıcı İçi Stil Menüsü (`GS`):** Üst/alt yazı boyutu, arka plan opaklığı, dikey konum, 4 renk teması ve hızlı **Kaynak Dil → Hedef Dil** seçimi.
- **Otomatik Arayüz Dili:** Windows / tarayıcı dilin Türkçeyse Türkçe, İngilizceyse İngilizce açılır.

### 📖 Kelime & Kalıp Öğrenme
- **Kelime Kelime Sözlük:** Kelimenin üzerine gelince video otomatik durur; anlamı, kelime türleri, fonetik okunuşu, sesli telaffuzu ve **gerçek İngilizce + Türkçe örnek cümleler** açılır.
- **Kalıp (Phrase) Yakalama:** *"content creator"*, *"give up"*, *"at the end of the day"* gibi bağlamdaki çoklu kalıpları otomatik önerir; ayrıca altyazıda **fareyle seçtiğin 2–7 kelimeyi** tek parça çevirip kaydedebilirsin.
- **Sağda Canlı Transkript & Cümle Sonu Duraklatma:** Tüm altyazıları sağ panelde ara, tıklayıp o saniyeye atla; telaffuz pratiği (shadowing) için her cümle bitiminde otomatik duraklatma aç.
- **Klavye Kısayolları:** `A` Önceki cümle · `S` Tekrar et · `D` Sonraki cümle · `R` Cümle döngüsü (Loop).

### 🎯 Alıştırma Stüdyosu (SRS + Günlük Seri)
- **Aralıklı Tekrar (SRS):** Kaydettiğin kelimeleri `1 → 3 → 7 → 14 → 30` gün aralıklarla tam unutmak üzereyken karşına çıkarır.
- **4 Alıştırma Modu:** 🃏 Bilgi Kartları (Flashcards) · ✅ Çoktan Seçmeli Test · ⌨️ Yazma · 🎧 Dinleme.
- **Tam Saniye Kaydı:** Kelime Defteri'nden video linkine tıklayınca video direkt o kelimenin geçtiği saniyeden açılır.
- **Anki CSV / JSON** dışa ve içe aktarma, günlük hedef ve seri (streak) takibi.

### 🎙️ Opsiyonel: Ücretsiz Microsoft Neural Türkçe Dublaj
- `edge-tts` (**Emel Neural** / **Ahmet Neural**) ile ön-yüklemeli, cümleleri ortadan kesmeyen ve **`1.5x` / `2x`** video hızına canlı uyum sağlayan Türkçe dublaj.

---

## 🚀 Kurulum (Chrome / Edge / Brave)

1. Sağ üstten **Code → Download ZIP** ile indirip klasöre çıkarın (veya `git clone` yapın).
2. Tarayıcınızda adres çubuğuna `chrome://extensions` *(Edge için `edge://extensions`)* yazın.
3. Sağ üstten **Geliştirici modu (Developer mode)** anahtarını açın.
4. **Paketlenmemiş öğe yükle (Load unpacked)** butonuna basıp `GokturkSub` klasörünü seçin.
5. YouTube, Netflix veya Prime Video'da altyazılı (CC) bir video açın ve oynatıcıdaki **`GS`** butonuna tıklayın!

### 🎙️ Opsiyonel: Neural Türkçe Dublaj Kurulumu
> *Dublaj kullanmayacaksanız Python kurmanıza gerek yoktur; eklenti tek başına eksiksiz çalışır.*

```bash
pip install edge-tts
```
- **Tek seferlik çalıştırmak için:** `DublajBaslat.bat` dosyasına çift tıklayın.
- **Windows açılışında siyah penceresiz otomatik çalışması için:** `OtomatikBaslatKur.bat` dosyasına bir kez çift tıklayın *(kaldırmak için: `OtomatikBaslatKaldir.bat`)*.

---

## 🤝 Katkıda Bulunma

Bu proje topluluğa aittir. Yeni video platformları (`src/platforms.js`), yeni arayüz dilleri (`src/i18n.js`), hata düzeltmeleri veya yeni öğrenme modları eklemek için **Issue** açabilir ya da **Pull Request** gönderebilirsiniz.

Birilerine faydası dokunması dileğiyle! ⭐

<img width="1805" height="1022" alt="image" src="https://github.com/user-attachments/assets/581295bc-22e4-4037-b921-0d7bd18d28b8" />

<img width="299" height="670" alt="image" src="https://github.com/user-attachments/assets/2d0628d9-f39a-4665-82e4-75609b36bbd4" />

<img width="2535" height="1188" alt="image" src="https://github.com/user-attachments/assets/81ecdfc1-57c6-4e64-8247-82eb9c397752" />

