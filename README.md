# Ses Stüdyosu

Telefonda söylerken hangi notada olduğunu canlı gösteren (Do, Re, Mi…), sesini kaydeden ve aynı anda karaoke altyapısı çalan küçük bir web uygulaması.

- **Canlı nota:** mikrofonla nota adı, sent sapması, hedef notaya göre alçak/yüksek göstergesi ve son 8 saniyenin nota izi.
- **Kayıt:** kayıtlar tarihli olarak tarayıcının kendi deposunda (IndexedDB) saklanır; paylaş ile Dosyalar'a kaydedilebilir.
- **Analiz:** her kayıt için tam nota oranı (±20 sent), ortalama sapma, ses aralığı, başı/ortası/sonu ve nota nota sapma. Telefondaki bir ses dosyası da analiz edilebilir.
- **Karaoke:** ses/video dosyası ya da herkese açık bir YouTube linki.

Uygulama tek dosyadır: `index.html`. Kaynak `src/` klasöründe; `python3 src/build.py` ile `index.html` yeniden üretilir.

Hiçbir ses kaydı sunucuya gönderilmez; her şey telefonda kalır.
