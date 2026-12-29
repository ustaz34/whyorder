# whyorder

**Bir listenin neden o sırada olduğunu bulan ve yerinde olmayanları işaretleyen tarayıcı eklentisi.**

[English](README.md)

![Ürün listesinin yanında panel: bulunan kural "Yorum, büyükten küçüğe"; üç reklamlı ürün yukarı alınmış olarak işaretli](docs/shop-tr.png)

"Önerilen" ürünler, puan tabloları, "en iyi 20" listeleri… Hepsinin bir sıralama kuralı var ama çoğu zaman yazmıyor. Düğmeye bas; whyorder listeyi okusun, kuralı bulsun ve kurala uymayanları göstersin. Uyan kural yoksa bunu söyler; o zaman da sayfanın sırasını kendi ölçünle karşılaştırabilirsin: güvenilir puan, en çok yorum, en ucuz, en büyük indirim.

(Yukarıdaki mağaza, uydurma ürünlerle hazırlanmış bir deneme sayfasıdır.)

## Eklentiyi kur

Henüz Chrome Web Mağazası'nda değil.

1. [Kodu indir](https://github.com/ustaz34/whyorder/archive/refs/heads/main.zip) ve zip'i aç.
2. `chrome://extensions` adresine git, **Geliştirici modu**nu aç.
3. **Paketlenmemiş öğe yükle**'ye bas ve `extension` klasörünü seç.
4. Bir ürün araması ya da tablolu bir sayfa açıp whyorder düğmesine bas. Kapatmak için yeniden bas ya da Esc.

**Gizlilik.** Düğmeye basana kadar hiçbir sayfaya erişemez; basınca yalnızca o sekmeyi okur. Hiçbir yere veri göndermez.

**Siteler.** Siteye özel kural yoktur, tek istisnayla: "Sponsorlu" yazısını açıklaması olmayan bir resim olarak koyan mağazalarda (Trendyol böyle) reklam ancak o resmin dosyasından tanınır; bu dosyalar [elle listelenir](extension/read.js). Mağaza resmi değiştirirse liste güncellenene kadar reklamlar görünmez. Eklenti fiyat ya da puan içeren, tekrar eden kutuları ve tabloları arar. Okuma bölümü tek bir canlı sitede denendi: bir Trendyol arama sayfasında (Aralık 2026) 36 ürünün hepsinin adını, fiyatını, puanını ve yorum sayısını okudu. Diğer denemeler [benzetilmiş sayfalarda](test/pages) yapıldı; yanlış okuduğu siteler çıkacaktır. "Tabloyu kopyala" tam olarak ne okuduğunu gösterir; hata bildirirken onu ekle.

## Diğer kullanımlar

- **Sayfa:** `index.html` dosyasını aç, tabloyu yapıştır.
- **Komut satırı:** `node bin/whyorder.js liste.csv --tr`
- **Kod:** `const { analyze, describe } = require('./whyorder.js')`

## İşin ince yerleri

- **Yeterince formül denersen biri mutlaka uyar.** Bu yüzden kural, sırayı *sıkıştırma* yolu sayılır: kuralı, istisnalarını ve açık bıraktığı eşitlikleri yazmak, listeyi ezberlemekten belirgin biçimde kısa değilse kural bildirilmez. Rastgele dizilmiş bir listede kural görme olasılığı en çok %1'dir.
- **Hangi satır kaydı?** "B, A" sırasında ikisi de kaymış olabilir. Bir satır ancak bütün en kısa açıklamalarda dışarıda kalıyorsa kesin işaretlenir.
- **Eşitlik kanıt değildir.** "Stokta olanlar önce" birçok listeye uyar, çünkü neredeyse hiçbir şey söylemez. Açıklanmayan kısım kurala maliyet yazılır.
- **1.250 kaçtır?** 1250 de olabilir, 1,25 de. Kararı tek hücre değil, sütunun tamamı verir.
- **Sıra numarası sütunu** her listeyi "açıklar"; yok sayılır ve bu belirtilir.

## Sınırlar

Yalnızca verdiğin sütunları görür. Kişiye özel ya da yapay zekâyla yapılan sıralamalarda çoğunlukla "kural yok" der. İşaretli satır hile kanıtı değildir. 12 satır gibi kısa listelerde, kaymış satır da varsa genellikle sessiz kalır. Formüller en çok iki sütun kullanır; ilk 300 satır okunur.

Ölçümler, benzer çalışmalar ve katkı notları [İngilizce README](README.md) içindedir. Lisans: MIT.
