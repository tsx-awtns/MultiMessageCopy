# MultiMessageCopy: Kebijakan Privasi

Versi 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Dokumen ini menjelaskan data apa yang digunakan MultiMessageCopy, ke mana data itu pergi, dan cara menghapusnya. Dokumen ini menggambarkan apa yang dilakukan kode sumber yang dipublikasikan.

## Cakupan dokumen ini

MultiMessageCopy adalah proyek sumber terbuka yang dipublikasikan oleh Eiris di GitHub. Proyek ini terdiri dari dua bagian: plugin yang berjalan di dalam Discord, Vesktop, Equibop, atau browser kamu, dan penginstal untuk Windows dengan skrip PowerShell-nya.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git, dan registri npm milik pihak lain. Mereka memproses data menurut aturan mereka sendiri, dan dokumen ini tidak berbicara atas nama mereka.

MultiMessageCopy tidak memiliki server sendiri dan tidak memiliki akun sendiri. Tidak ada iklan, analitik, atau pelacakan, dan pesan atau pengaturanmu tidak dikirim ke proyek.

## Apa yang dibaca plugin di Discord

Plugin hanya bekerja dengan pesan yang memang sudah bisa dilihat oleh akun Discord kamu. Plugin membacanya saat kamu memilih, menyalin, menyimpan sebagai gambar, atau mengekspor, atau saat kamu membuka salah satu jendela ini. Ini dapat mencakup:

- teks pesan, waktunya, suntingan, balasan, pesan yang diteruskan, pesan yang disematkan, dan tautan
- nama, nama tampilan, nama panggilan server, ID pengguna, dan avatar orang-orang di obrolan
- nama dan ID obrolan atau kanal, server, dan peran yang disebut
- lampiran, gambar, video, stiker, emoji, dan pratinjau tautan
- reaksi beserta jumlahnya, dan jajak pendapat beserta jawaban dan jumlah suaranya. Plugin tidak membaca siapa yang bereaksi atau memilih.
- ID penggunamu sendiri, untuk menandai pesanmu dalam ekspor

Pesan yang lebih lama dimuat melalui aplikasi Discord dengan login Discord biasa milikmu. Plugin tidak membaca atau menyimpan kata sandi atau token login kamu.

Tujuannya selalu fungsi yang kamu mulai. Pesan yang dipilih tetap ada di memori sampai kamu keluar dari pemilihan, menutup jendela, atau mengakhiri aplikasi.

## Apa yang disimpan di perangkatmu

- Pengaturan plugin: pilihanmu, misalnya format, warna, bahasa, dan apakah nama disembunyikan. Mod klien, Vencord atau Equicord, menyimpannya bersama pengaturan lainnya. Kata-kata yang kamu masukkan untuk disembunyikan tidak disimpan.
- Ekspor terakhir: untuk setiap obrolan yang kamu ekspor seluruhnya, ID kanal, ID pesan terbaru, dan waktunya. Inilah yang memungkinkan "Baru sejak". Tidak ada teks pesan yang disimpan di sana.
- Papan klip: apa yang kamu salin masuk ke papan klip sistemmu. Windows dapat menyimpan riwayat papan klip atau menyinkronkannya jika kamu mengaktifkannya.
- File yang diekspor: disimpan di tempat yang kamu pilih. MultiMessageCopy tidak menyimpan daftarnya dan tidak pernah menghapusnya.
- File sementara di desktop: setiap ekspor ditulis lebih dulu ke folder yang namanya diawali mmc-work-export. Folder itu dapat berisi pesan, media, dan file jadi dari ekspor tersebut dalam bentuk yang dapat dibaca. Folder dihapus saat kamu menutup ekspor yang selesai, saat kamu membatalkan, dan saat ekspor gagal. Setelah crash, ekspor berikutnya menghapusnya. Data yang dihapus dapat tetap ada di drive sampai ditimpa. Pembaru PowerShell yang lama memakai folder yang diawali mmc-update.

## Kapan data keluar dari perangkatmu

Tidak semuanya bersifat lokal. Koneksi berikut ada:

- Discord (discord.com): memuat pesan yang lebih lama untuk "Pilih semua" dan untuk ekspor. Discord melihat kanal mana yang diminta, seperti saat kamu menggulir ke atas di obrolan.
- Server media Discord (cdn.discordapp.com, media.discordapp.net, dan sejenisnya): mengunduh file jika kamu mengaktifkan unduhan media, dan gambar untuk pembuatan PDF dan gambar.
- GitHub (github.com, api.github.com, raw.githubusercontent.com, dan server unduhannya): pemeriksaan pembaruan saat aplikasi dimulai, jika diaktifkan, dan selalu saat kamu membuka pengaturan plugin atau mencari pembaruan. Pembaruan dan penginstal juga diunduh dari sana.

Setiap server yang kamu hubungi melihat alamat IP, waktu, dan detail teknis seperti nama program. MultiMessageCopy tidak menambahkan nama, isi pesan, atau pengenal sendiri ke permintaan ke GitHub. GitHub menunjukkan kepada proyek seberapa sering sebuah file diunduh, tetapi tidak oleh siapa.

File HTML yang diekspor juga dapat menghubungi Discord: jika kamu tidak mengunduh medianya, browser memuat gambar dari server Discord saat seseorang membuka file itu. File PDF, Word, dan Excel, serta ekspor dengan media yang diunduh, berisi gambarnya sendiri atau hanya tautan.

## Pesan orang lain

Ekspor atau salinan biasanya berisi data pribadi orang lain. Kamu yang menentukan apa yang disimpan, di mana menyimpannya, dan kepada siapa memberikannya, dan kamu bertanggung jawab atasnya. Tergantung tempat tinggal dan tujuan penggunaanmu, hukum perlindungan data, hak cipta, kerahasiaan, dan ketentuan Discord dapat berlaku.

- Ekspor hanya yang kamu perlukan, dan hapus jika sudah tidak diperlukan.
- Tanyakan kepada orang yang bersangkutan sebelum meneruskan atau memublikasikan pesan mereka.
- Ekspor tidak dilindungi kata sandi. File HTML dienkripsi agar perubahan dapat diketahui, tetapi kuncinya ada di dalam file. Siapa pun yang memiliki file dapat membacanya.

## Menyembunyikan nama

"Sembunyikan nama" mengganti nama yang dikenal, ID, avatar, tautan Discord, dan nama file, serta kata-kata yang kamu tambahkan. Ini bekerja di perangkatmu, sebelum apa pun disalin atau disimpan.

Ini adalah bantuan, bukan jaminan anonimitas. Nama panggilan yang tidak diketahui plugin, nama yang sangat pendek, gaya menulis, waktu, gambar, tautan lain, dan isinya sendiri tetap dapat menunjukkan siapa seseorang. Selalu periksa hasilnya sebelum membagikannya.

## Penginstal dan pembaruan

Penginstal dan skrip tidak membaca pesan Discord. Mereka mencari Discord, Vesktop, Equibop, browser, folder sumber, dan alat build di komputermu: di folder yang dikenal, program yang berjalan, dan daftar program terinstal di Windows. Hasilnya tetap di komputermu.

- GitHub: versi terbaru MultiMessageCopy dan file-filenya, kode sumber Vencord atau Equicord, juga saat kamu meminta penginstal mengambil versi terbarunya, dan program yang dipakai proyek-proyek ini untuk menghubungkan Discord ke build mereka.
- Registri npm (registry.npmjs.org): pnpm dan paket yang dibutuhkan Vencord atau Equicord untuk build. Proses build sendiri dapat memuat file lain yang diminta proyek-proyek ini.
- nodejs.org dan GitHub: salinan pribadi Node.js dan Git, hanya jika tidak ada atau tidak cocok dan hanya setelah kamu setuju.
- GitHub dan nodejs.org: versi terbaru Vencord, Equicord, Vesktop, Equibop, Git, dan Node.js, saat penginstal dimulai, saat kamu mencari lagi atau menambahkan folder, dan setelah sebuah tugas selesai, misalnya setelah pembaruan berhasil. Penginstal hanya mencari yang ditemukannya di komputer ini.

Penginstal menyimpan datanya di folder MultiMessageCopy di %APPDATA% dan %LOCALAPPDATA%:

- folder sumber, target, dan versi yang diinstalnya, serta pengaturan penginstalmu
- browser yang kamu konfirmasi di penyiapan browser, dengan checksum build tersebut. Penginstal tidak membaca data browser apa pun
- log berisi langkah-langkah, jalur folder, dan keluaran alat build. Jalur folder dapat berisi nama pengguna Windows kamu. Log yang lebih lama dari 30 hari dihapus saat penginstal dijalankan berikutnya.
- cadangan folder plugin dan file pengaturan tempat Vesktop atau Equibop menyimpan folder yang dipilih. Secara bawaan, 10 cadangan plugin terbaru dari setiap instalasi disimpan.
- salinan file yang kamu ubah sendiri di folder Vencord atau Equicord, dibuat sebelum folder itu diperbarui. Secara bawaan, 10 salinan terbaru dari setiap folder disimpan.
- catatan setiap perubahan: folder, commit, serta nama dan checksum file yang diubah. Bersama salinan build sebelumnya, catatan ini dipakai untuk membatalkan perubahan yang terhenti. Salinan build dihapus setelah perubahan selesai atau dibatalkan. Dari perubahan yang selesai, secara bawaan 20 catatan terbaru disimpan.
- laporan diagnosis, hanya jika kamu menyimpannya. Nama pengguna, jalur folder, alamat, dan nama file yang kamu ubah tidak disertakan. Diagnosis menanyakan versi terbaru ke GitHub dan tidak mengirim hal lain.
- salinan penginstal agar plugin dapat memulainya, dan alat build pribadi

Log dan cadangan tidak berisi pesan Discord, dan tidak satu pun dari ini diunggah.

## Desktop dan browser

Di desktop, unduhan media, PDF, gambar, dan penginstal memakai komponen pembantu yang berjalan di luar halaman Discord. Komponen ini hanya menerima server media Discord dan GitHub sebagai alamat.

Di browser, komponen pembantu itu tidak ada. Pengaturan dan ekspor terakhir disimpan di penyimpanan browser untuk discord.com atau oleh ekstensi, file disimpan sebagai unduhan biasa, dan PDF, pembuatan gambar, serta penginstal tidak tersedia. Menghapus data browser untuk discord.com akan menghapus penyimpanan ini.

## Berapa lama data tersimpan dan cara menghapusnya

- "Privasi dan data" di pengaturan plugin menunjukkan apa yang disimpan. Di sana kamu dapat menghapus ekspor terakhir, log, cadangan, dan file sementara.
- "Privasi dan data" di penginstal melakukan hal yang sama untuk log, cadangan, file sementara, dan alat build pribadi.
- Catatan perubahan dan laporan diagnosis juga dapat dihapus di penginstal. Catatan dan cadangan perubahan yang belum selesai tetap ada sampai kamu memutuskan.
- File yang diekspor, papan klip, dan unduhan tetap ada sampai kamu menghapusnya.
- Pencopotan menghapus folder plugin dan membuat build mod klien tanpanya. Pengaturan plugin, ekspor terakhir, data penginstal, dan folder sumber tetap ada, sehingga kamu bisa kembali. Setelah itu kamu dapat menghapus %APPDATA%\MultiMessageCopy dan %LOCALAPPDATA%\MultiMessageCopy.
- Jika kamu mengaktifkan sinkronisasi cloud di Vencord atau Equicord, pengaturan plugin dapat menjadi bagiannya. Kamu mengaturnya di mod klien.

## Pertanyaan dan perubahan

Proyek tidak menerima pesan, pengaturan, atau ekspormu, jadi tidak dapat mencari, memperbaiki, atau menghapusnya untukmu. Untuk data yang disimpan Discord, GitHub, atau pihak lain, silakan hubungi mereka.

Pertanyaan tentang MultiMessageCopy dapat diajukan di halaman issue proyek di GitHub. Halaman itu bersifat publik, jadi jangan memposting data pribadi atau pesan di sana.

Dokumen ini adalah bagian dari plugin dan berubah bersamanya. Versi dan tanggal ditampilkan di bagian atas, dan versi sebelumnya dapat dibaca di riwayat repositori.

---

File ini dibuat dari `privacy/id.json`. Teks yang sama merupakan bagian dari plugin dan penginstal, dan dapat dibaca di sana tanpa internet.
