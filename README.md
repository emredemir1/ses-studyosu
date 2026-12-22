# Ses Stüdyosu

Telefonda söylerken hangi notada olduğunu canlı gösteren (Do, Re, Mi…), sesini kaydeden ve aynı anda karaoke altyapısı çalan küçük bir web uygulaması.

- **Canlı nota:** mikrofonla nota adı, sent sapması, hedef notaya göre alçak/yüksek göstergesi ve son 8 saniyenin nota izi.
- **Kayıt:** kayıtlar tarihli olarak tarayıcının kendi deposunda (IndexedDB) saklanır; paylaş ile Dosyalar'a kaydedilebilir. Kayıt sürerken 15 saniyede bir ve uygulama arka plana geçince ara yedek alınır; telefon uygulamayı kapatırsa o ana kadarki ses "yarım kalmış" etiketiyle durur, notaları bir sonraki açılışta çıkarılır.
- **Analiz:** her kayıt için tam nota oranı (±20 sent), ortalama sapma, ses aralığı, başı/ortası/sonu ve nota nota sapma. Telefondaki bir ses dosyası da analiz edilebilir.
- **Kendi altyapın:** Söyle sekmesinde ses/video dosyası ya da herkese açık bir YouTube linki çalarken söyleyebilirsin.
- **Karaoke sekmesi (şimdilik kapalı):** hazır şarkılar uygulamanın içinde çalınır (piyano, bas, istenirse melodi sesi; hepsi tarayıcıda üretilir, ses dosyası yok). Söylerken o an söylenmesi gereken nota büyük yazılır, kayan çubuklar sıradaki notaları, renkli çizgi senin sesini gösterir. Şarkı sonunda kaç notanın doğru olduğu, satır satır sonuç ve kısa bir öneri çıkar; istersen kaydın Kayıtlar'a eklenir. Ton düğmeleriyle şarkı sesine göre alçaltılıp yükseltilebilir.

**Kayıt dinlet:** telefondaki bir ses kaydı mikrofon kullanılmadan, dosyanın kendisi çözülerek dinletilir (Söyle'de çubukların üstündeki düğme ya da Kayıtlar'daki düğme). Kayıt analiz edilip Kayıtlar'a eklenir ve kendiliğinden çalar; çalarken o anki nota canlı görünür. Neden mikrofonla değil: iPhone'da Safari mikrofonu açınca sayfadaki bütün sesi telefon görüşmesi seviyesine indiriyor ([WebKit hata 236219](https://bugs.webkit.org/show_bug.cgi?id=236219)). Çalarken `navigator.audioSession.type = 'playback'`, mikrofondan önce `'auto'` yapılır. Aynı dosya ikinci kez seçilirse yeni kayıt eklenmez, listedeki açılır.

**iPhone'a özel önlemler:** arka plandan ya da telefon görüşmesinden dönünce ses motoru duraklamış olabilir ([263627](https://bugs.webkit.org/show_bug.cgi?id=263627)); uygulama bunu saatinden anlar, donmuş notayı göstermez ve motoru yeniden başlatır. Depo bağlantısı arka planda kopabilir ([277615](https://bugs.webkit.org/show_bug.cgi?id=277615)); yazma ve okuma bağlantı yenilenip bir kez daha denenir. Sessiz konumda Web Audio duyulmaz ([237322](https://bugs.webkit.org/show_bug.cgi?id=237322)); hedef nota çalınırken oturum `'playback'` yapılır. Safari, 7 gün girilmeyen sitenin verisini silebilir; Safari sekmesinde Kayıtlar'ın üstünde bu not görünür.

**Karaoke (şimdilik kapalı):** `src/app.js` içindeki `KAR_ON = false` ile sekme gizli; kod `src/kar.js`'te duruyor. Açınca aşağıdakiler geçerli.

**Kendi şarkıların:** bir şarkı linkiyle (`#k=…`) uygulamaya hedef notalar eklenir; altyapı telefondan seçilen bir ses dosyası ya da linkteki YouTube videosudur (video uygulamanın içinde oynar, notalar video zamanına bağlıdır; YouTube'da ton değişmez). Şarkı, notaları ve altyapı yalnız o telefonun tarayıcı deposunda durur, bu depoya ya da bir sunucuya gitmez. Ton düğmeleri altyapının tonunu hızını değiştirmeden kaydırır (tarayıcıda faz vokoder, `src/pv.js`). İlk çalışta videoda ilk söz başlayınca çubukların üstündeki düğmeye dokunulur, ilk çubuk oraya oturur; dokunulmazsa uygulama zamanlamayı sesten bulur (tek ve açık bir en iyi kayma çıkınca). Sonra söylerken son 25 saniyeye göre ince ayar yapılır. Zamanlama düğmeleri notaları 0,2 saniyelik adımlarla, şarkı çalarken de kaydırır. Video saati `getCurrentTime()` adım adım güncellense bile yalnız yeni değerlerle düzeltilir. Kendi şarkılarda melodi sesi varsayılan olarak kapalıdır. Linkin sürümü (`v`) artınca kayıtlı zamanlama sıfırlanır.

Hazır şarkılar yalnızca telifsiz eserlerdir (geleneksel ya da süresi dolmuş). Şarkı verisi `src/kar.js` içindeki `SONGS` listesindedir: vuruş/nota listesi (`mel`), akorlar (`chords`), giriş, ara ve bitiş (`intro`, `inter`, `outro`) ve heceleri `·` ile ayrılmış sözler (`verses`).

Uygulama tek dosyadır: `index.html`. Kaynak `src/` klasöründe; `python3 src/build.py` ile `index.html` yeniden üretilir.

Hiçbir ses kaydı sunucuya gönderilmez; her şey telefonda kalır.
