Kerjakan di folder ~/workspace/haemuse (aplikasi Electron HaeMuse v0.4.4-dev, JANGAN build ZIP, JANGAN push, kode saja).

Tugas: kuota WEB (Muse/Claude) harus tampil lengkap seperti kuota API — % terpakai (contoh: 86%), jendela 5 jam + mingguan, tanggal reset (contoh: "Reset 14 Des"), DAN token tambahan (topupBalance/topupTotal, contoh: "Token tambahan 0% (sisa 50 M token)") — di sidebar, dashboard, dan popup Quotas/Overview. Sekarang kuota web tidak terbaca ("?" / "tidak terbaca"), padahal kuota API tampil lengkap.

Baca dulu: ~/workspace/haemuse/v4-design/cara-cek-kuota-repo-lain.md — itu riset cara 3 repo multi-Muse lain mengecek kuota. ADOPSI langsung pola mereka, jangan bikin dari nol:
1. muse-switcher (MIT): intercept fetch/XHR di dalam slot web, cari objek subscription.usage di JSON response; plus panggil server action fetchSubscriptionAction.
2. ldjx7/multi-agent-account-manager (Apache-2.0): POST server action fetchSubscriptionAction langsung dari main process pakai session cookie.
3. muse2api (MIT): fallback — buka dialog Usage dengan klik, parse innerText panel (potong dari baris Usage ke Language).
Sumber kebenaran: objek JSON subscription.usage (percentUsed, quotaStatus, resetsAt, usageRowValueLabel, topupBalance/topupTotal). Atribusi lisensi ke CREDITS.md kalau mengadopsi.

Keadaan kode sekarang (cek sendiri di main.js + quota-logic.js): intercept fetch/XHR sudah ada tapi HANYA melihat response fetch/XHR — kalau subscription.usage tertanam di dokumen awal (RSC/inline script) tidak ketangkap; gate URL webRequest tidak cocok dengan POST server-action/RSC ke URL halaman itu sendiri; hidden-view ke /settings mengembalikan halaman kosong 0 karakter (jalur ini sudah terbukti mati — jadikan fallback terakhir saja, bukan utama); parseUsageJson sudah membaca topupBalance tapi tampilannya belum tentu menampilkan token tambahan — pastikan tampil.

Yang harus dikerjakan:
- Perbaiki intercept + scan dokumen tertanam + POST server action + fallback dialog-klik, supaya kuota web (86% + reset 14 Des + topup 50M) tampil di sidebar + dashboard + popup.
- Pastikan token tambahan selalu tampil dan tidak hilang saat % utama 100%.
- Tambah tes regresi di scripts/test-quota*.js yang mensimulasikan subscription.usage tertanam (86%, topup 50M, reset 14 Des) dan memastikan sidebar + dashboard + popup menampilkan ketiganya. Jalankan semua tes kuota sampai hijau.
- Update TODO.md bagian kuota.

JANGAN sentuh: kode companion (renderer/app.js bagian companion, scripts/test-companion-vm.js), scripts/test-model-picker-vm.js, scripts/test-dashboard-realtime-vm.js. Boleh sentuh renderer/app.js HANYA di fungsi tampilan kuota (getQuotaInfo dan pemakaiannya) kalau perlu menampilkan topup. JANGAN ubah versi/ZIP. Setujui semua permission yang muncul. Kalau bingung, kerjakan dengan caramu sendiri dan laporkan hasilnya + bukti tes di akhir.
