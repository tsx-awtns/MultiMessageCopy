# MultiMessageCopy: Gizlilik Politikası

Sürüm 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Bu belge MultiMessageCopy'nin hangi verilerle çalıştığını, bu verilerin nereye gittiğini ve onları nasıl sileceğini açıklar. Yayımlanan kaynak kodun ne yaptığını anlatır.

## Bu belge neyi kapsar

MultiMessageCopy, Eiris tarafından GitHub'da yayımlanan açık kaynaklı bir projedir. İki bölümü vardır: Discord, Vesktop, Equibop veya tarayıcında çalışan eklenti ve PowerShell betikleriyle birlikte Windows yükleyicisi.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git ve npm kayıt deposu başkalarına aittir. Verileri kendi kurallarına göre işlerler ve bu belge onlar adına konuşmaz.

MultiMessageCopy'nin kendi sunucusu ve kendi hesabı yoktur. Reklam, analiz veya izleme içermez ve mesajlarını ya da ayarlarını projeye göndermez.

## Eklenti Discord'da ne okur

Eklenti yalnızca Discord hesabının zaten görebildiği mesajlarla çalışır. Onları seçtiğinde, kopyaladığında, resim olarak kaydettiğinde, dışa aktardığında veya bu pencerelerden birini açtığında okur. Şunları içerebilir:

- mesajların metni, saati, düzenlemeleri, yanıtları, iletilen mesajlar, sabitlenen mesajlar ve bağlantılar
- sohbetteki kişilerin adları, görünen adları, sunucu takma adları, kullanıcı kimlikleri ve avatarları
- sohbetin veya kanalın, sunucunun ve bahsedilen rollerin adları ve kimlikleri
- ekler, resimler, videolar, çıkartmalar, emojiler ve bağlantı önizlemeleri
- sayılarıyla birlikte tepkiler ve yanıtları ile oy sayılarıyla birlikte anketler. Eklenti kimin tepki verdiğini veya oy kullandığını okumaz.
- dışa aktarımda mesajlarını işaretlemek için kendi kullanıcı kimliğin

Daha eski mesajlar, normal Discord oturumunla Discord uygulaması üzerinden yüklenir. Eklenti şifreni veya oturum anahtarını okumaz ve kaydetmez.

Amaç her zaman başlattığın işlevdir. Seçilen mesajlar, seçimden çıkana, pencereyi kapatana veya uygulamayı sonlandırana kadar bellekte kalır.

## Cihazında ne saklanır

- Eklenti ayarları: biçim, renkler, dil ve isimlerin gizlenip gizlenmeyeceği gibi seçimlerin. İstemci modu, Vencord veya Equicord, bunları diğer ayarlarıyla birlikte kaydeder. Gizlemek için yazdığın kelimeler kaydedilmez.
- Son dışa aktarım: tamamen dışa aktardığın her sohbet için kanal kimliği, en yeni mesajın kimliği ve saat. "Sonrası yeni" özelliği böyle çalışır. Orada mesaj metni saklanmaz.
- Pano: kopyaladıkların sisteminin panosuna gider. Açtıysan Windows bir pano geçmişi tutabilir veya bunu eşitleyebilir.
- Dışa aktarılan dosyalar: seçtiğin yere kaydedilir. MultiMessageCopy bunların listesini tutmaz ve onları asla silmez.
- Bilgisayardaki geçici dosyalar: her dışa aktarma önce adı mmc-work-export ile başlayan bir klasöre yazılır. Bu klasör, dışa aktarmanın mesajlarını, medyasını ve tamamlanan dosyalarını okunabilir biçimde içerebilir. Tamamlanan dışa aktarmayı kapattığında, iptal ettiğinde ve dışa aktarma başarısız olduğunda kaldırılır. Çökmeden sonra onu bir sonraki dışa aktarma kaldırır. Silinen veriler, üzerlerine yazılana kadar sürücüde kalabilir. Eski PowerShell güncelleyicisi, adı mmc-update ile başlayan bir klasör kullanır.

## Veriler cihazından ne zaman çıkar

Her şey yerel değildir. Şu bağlantılar vardır:

- Discord (discord.com): "Tümünü seç" ve dışa aktarımlar için eski mesajların yüklenmesi. Discord, sohbette yukarı kaydırdığında olduğu gibi hangi kanalın istendiğini görür.
- Discord medya sunucuları (cdn.discordapp.com, media.discordapp.net ve benzerleri): medya indirmeyi açarsan dosyaların, PDF ve resim oluşturma için de resimlerin indirilmesi.
- GitHub (github.com, api.github.com, raw.githubusercontent.com ve indirme sunucuları): açıksa uygulama başlarken yapılan güncelleme denetimi ve eklenti ayarlarını açtığında veya güncelleme aradığında her zaman yapılan denetim. Güncellemeler ve yükleyici de oradan indirilir.

Bağlandığın her sunucu IP adresini, saati ve programın adı gibi teknik ayrıntıları görür. MultiMessageCopy, GitHub'a giden isteklere ad, mesaj içeriği veya kendine ait bir kimlik eklemez. GitHub projeye bir dosyanın kaç kez indirildiğini gösterir, ama kimin indirdiğini göstermez.

Dışa aktarılan bir HTML dosyası da Discord'a bağlanabilir: medyayı indirmediysen, biri dosyayı açtığında tarayıcı resimleri Discord sunucularından yükler. PDF, Word ve Excel dosyaları ile medyası indirilmiş dışa aktarımlar kendi resimlerini veya yalnızca bağlantıları içerir.

## Başkalarının mesajları

Bir dışa aktarım veya kopya genellikle başkalarının kişisel verilerini içerir. Neyi kaydedeceğine, nerede tutacağına ve kime vereceğine sen karar verirsin ve bundan sen sorumlusun. Yaşadığın yere ve kullanım amacına göre veri koruma hukuku, telif hakkı, gizlilik yükümlülüğü ve Discord koşulları geçerli olabilir.

- Yalnızca ihtiyacın olanı dışa aktar ve artık ihtiyacın olmadığında sil.
- Mesajlarını başkasına vermeden veya yayımlamadan önce ilgili kişilere sor.
- Dışa aktarımlar şifreyle korunmaz. HTML dosyaları, değişiklikler fark edilsin diye şifrelenir, ancak anahtar dosyanın içindedir. Dosyaya sahip olan herkes onu okuyabilir.

## İsimleri gizleme

"İsimleri gizle" bilinen adları, kimlikleri, avatarları, Discord bağlantılarını ve dosya adlarını, ayrıca eklediğin kelimeleri değiştirir. Hiçbir şey kopyalanmadan veya kaydedilmeden önce cihazında çalışır.

Bu bir yardımdır, anonimlik garantisi değildir. Eklentinin bilmediği takma adlar, çok kısa adlar, yazım tarzı, saatler, resimler, diğer bağlantılar ve içeriğin kendisi yine de birinin kim olduğunu gösterebilir. Paylaşmadan önce sonucu her zaman kontrol et.

## Yükleyici ve güncellemeler

Yükleyici ve betikler Discord mesajlarını okumaz. Bilgisayarında Discord, Vesktop, Equibop, tarayıcılar, kaynak klasörleri ve derleme araçlarını ararlar: bilinen klasörlerde, çalışan programlarda ve Windows'un yüklü programlar listesinde. Sonuç bilgisayarında kalır.

- GitHub: MultiMessageCopy'nin en yeni sürümü ve dosyaları, yükleyiciye en yeni sürümlerini aldırdığında da Vencord veya Equicord'un kaynak kodu ve bu projelerin Discord'u kendi derlemelerine bağladığı program.
- npm kayıt deposu (registry.npmjs.org): pnpm ve Vencord veya Equicord'un derleme için ihtiyaç duyduğu paketler. Derlemenin kendisi bu projelerin istediği başka dosyaları da yükleyebilir.
- nodejs.org ve GitHub: Node.js ve Git'in özel kopyaları, yalnızca eksik veya uygun değillerse ve yalnızca sen kabul ettikten sonra.
- GitHub ve nodejs.org: yükleyici başladığında, yeniden arama yaptığında veya klasör eklediğinde ve bir işlem bittikten sonra, örneğin başarılı bir güncellemeden sonra Vencord, Equicord, Vesktop, Equibop, Git ve Node.js için en yeni sürümler. Yalnızca bu bilgisayarda bulduklarını sorgular.

Yükleyici verilerini %APPDATA% ve %LOCALAPPDATA% içindeki MultiMessageCopy klasöründe tutar:

- yüklediği kaynak klasörleri, hedefler ve sürümler ile yükleyici ayarların
- tarayıcı kurulumunda onayladığın tarayıcı ve o derlemenin sağlama toplamı. Yükleyici hiçbir tarayıcı verisini okumaz
- adımları, klasör yollarını ve derleme araçlarının çıktısını içeren günlükler. Klasör yolları Windows kullanıcı adını içerebilir. 30 günden eski günlükler, yükleyici bir sonraki çalıştığında silinir.
- eklenti klasörünün ve Vesktop ya da Equibop'un seçilen klasörü sakladığı ayar dosyasının yedekleri. Varsayılan olarak her kurulum için en yeni 10 eklenti yedeği tutulur.
- bir Vencord veya Equicord klasöründe kendi değiştirdiğin dosyaların, o klasör güncellenmeden önce alınan kopyaları. Varsayılan olarak her klasörün en yeni 10 kopyası saklanır.
- her değişikliğin kaydı: klasör, commit'ler ve değişen dosyaların adları ile sağlama toplamları. Önceki derlemenin bir kopyasıyla birlikte, yarıda kalan bir değişikliği geri almak için kullanılır. Derlemenin kopyası, değişiklik tamamlandığında ya da geri alındığında silinir. Tamamlanan değişikliklerin varsayılan olarak en yeni 20 kaydı saklanır.
- tanılama raporları, yalnızca birini kaydedersen. Kullanıcı adları, klasör yolları, adresler ve değiştirdiğin dosyaların adları çıkarılır. Tanılama GitHub'a en yeni sürümü sorar ve başka bir şey göndermez.
- eklentinin başlatabilmesi için yükleyicinin bir kopyası ve özel derleme araçları

Günlükler ve yedekler Discord mesajı içermez ve bunların hiçbiri internete yüklenmez.

## Bilgisayar ve tarayıcı

Bilgisayarda medya indirme, PDF, resimler ve yükleyici, Discord sayfasının dışında çalışan bir yardımcı kullanır. Adres olarak yalnızca Discord medya sunucularını ve GitHub'ı kabul eder.

Tarayıcıda böyle bir yardımcı yoktur. Ayarlar ve son dışa aktarım, discord.com için tarayıcı depolamasında veya uzantıda tutulur, dosyalar normal indirme olarak kaydedilir; PDF, resim oluşturma ve yükleyici kullanılamaz. discord.com için tarayıcı verilerini temizlemek bu depolamayı siler.

## Veriler ne kadar kalır ve nasıl silinir

- Eklenti ayarlarındaki "Gizlilik ve veriler" nelerin saklandığını gösterir. Orada son dışa aktarımları, günlükleri, yedekleri ve geçici dosyaları silebilirsin.
- Yükleyicideki "Gizlilik ve veriler" aynısını günlükler, yedekler, geçici dosyalar ve özel derleme araçları için yapar.
- Değişiklik kayıtları ve tanılama raporları yükleyicide de silinebilir. Tamamlanmamış bir değişikliğin kayıtları ve yedekleri sen karar verene kadar kalır.
- Dışa aktarılan dosyalar, pano ve indirilenler sen silene kadar kalır.
- Kaldırma işlemi eklenti klasörünü siler ve istemci modunu eklenti olmadan derler. Geri dönebilmen için eklenti ayarları, son dışa aktarımlar, yükleyici verileri ve kaynak klasörü kalır. Sonrasında %APPDATA%\MultiMessageCopy ve %LOCALAPPDATA%\MultiMessageCopy klasörlerini silebilirsin.
- Vencord veya Equicord'da bulut eşitlemesini açtıysan, eklenti ayarları bunun bir parçası olabilir. Bunu istemci modunda sen yönetirsin.

## Sorular ve değişiklikler

Proje mesajlarını, ayarlarını veya dışa aktarımlarını almaz, bu yüzden senin yerine bunlara bakamaz, düzeltemez veya silemez. Discord, GitHub veya başkalarının tuttuğu veriler için onlarla iletişime geç.

MultiMessageCopy hakkındaki sorular projenin GitHub'daki sorun sayfasında sorulabilir. Bu sayfa herkese açıktır, bu yüzden orada özel veri veya mesaj paylaşma.

Bu belge eklentinin parçasıdır ve onunla birlikte değişir. Sürüm ve tarih en üstte gösterilir, önceki sürümler deponun geçmişinde okunabilir.

---

Bu dosya `privacy/tr.json` dosyasından oluşturulur. Aynı metin eklentinin ve yükleyicinin de parçasıdır ve orada internet olmadan okunabilir.
