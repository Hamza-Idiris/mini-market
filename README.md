# Suuq Baraka - POS Kaashiyaha + Maamulka Supervisor-ka

React + TypeScript + Tailwind + Lucide (frontend) - Express + SQLite (backend). Interface-ka oo dhan waa Soomaali.

## Rakibid (mar keliya)
Waxaad u baahan tahay Node.js 18 ama ka sare (nodejs.org). Kadib, gudaha folderka:

    npm install
    npm run build
    npm start

Fur: http://localhost:3001  (aaladaha kale ee shabakadda: http://IP-ga-server-ka:3001)
Maalmaha kale: `npm start` oo keliya.

PIN-ka tijaabada: Kaashiye Axmed = 1234, Faadumo = 2345, Supervisor (Maxamuud Xasan) = 9999.
**Beddel PIN-yadan** (Supervisor -> Nidaam -> PIN) ka hor intaadan isticmaalin dukaanka dhabta ah.

## Xogta (database)
- Faylka: `server/data/pos.sqlite` (SQLite, WAL). Iib kasta waa transaction: ama dhammaystiran ama midna (kayd ma lumo).
- Iibab isku id ah mar keliya ayaa la kaydiyaa (idempotent), xataa haddii la diro 3 jeer isku mar.
- Haddii aad hore u haysatay `server/data/db.json` (nooca hore), si toos ah ayaa loo soo dejin doonaa marka ugu horreysa.
- Xogta tijaabada ah (35 badeeco) waxaa laga abuuraa `server/seed.js` kaliya marka database-ku madhan yahay.
  Si aad ugu bilowdo xog dhab ah: jooji server-ka, tirtir `server/data/pos.sqlite*`, kadibna tirtir badeecooyinka tijaabada ee `seed.js`
  ama ku dar badeecooyinkaaga Supervisor -> Badeeco.

## Kaydka (backup)
- **Toos:** marka server-ku bilowdo iyo kasta 6 saacadood (BACKUP_EVERY_HOURS), waxaa la sameeyaa nuqul ku jira `server/data/backups/`.
  Waxaa la hayaa 40 ugu dambeeyay (BACKUP_KEEP). Nuqul kasta waa la hubiyaa (quick_check) ka hor intaan la aqbalin.
- **Gacan:** Supervisor -> Nidaam -> "Samee backup hadda", ama terminal: `npm run backup`.
- **Soo dejin:** isla boggaas "Soo deji" ka dhig nuqul ku keydso USB ama kombiyuutar kale. **Tan samee bil kasta ugu yaraan.**
- **Dib-u-celin:** jooji server-ka, kadibna `npm run restore -- pos-YYYYMMDD-HHMMSS-auto.sqlite`.
  Xogta hadda jirta waa la kaydiyaa (`pos.sqlite.before-restore-...`) ka hor inta aan la bedelin. Fayl xun/jiran waa la diidaa.
- Si backup-ku u galo meel kale (tusaale USB): `BACKUP_DIR=E:\pos-backups npm start`.

## Doorsoomayaasha (environment)
`PORT` (3001), `HTTPS_PORT` (3443), `HTTPS_HOSTS`, `DATA_DIR`, `BACKUP_DIR`, `BACKUP_EVERY_HOURS` (6), `BACKUP_KEEP` (40).

## Horumarin
    npm run server     # API (port 3001)
    npm run dev        # Vite (port 5173, /api waa la proxy-gareeyaa)

## Ogolaanshaha
Backend-ka ayaa ilaaliya: `/api/admin/*`, `/api/customers`, `/api/credit-*`, `/api/products`, `/api/stock-adjustments`
waa Supervisor kaliya (kaashiyuhu wuxuu helaa 403). Qiimaha iibsashada looma diro kaashiyaha. Server-ku wuu dib u xisaabiyaa qiimaha iyo wadarta iib kasta.

## Muuqaalka (Iftiin / Madow)
Badhanka qorraxda/dayaxa ee kore (ama Maamulka -> Muuqaalka): Iftiin, Madow, ama Nidaamka aaladda. Aalad kasta way xasuusataa doorashadeeda.

## Daabacaadda thermal iyo sanduuqa lacagta
Supervisor -> Nidaam -> "Daabacaha iyo Sanduuqa Lacagta":
1. **Daabacaha shabakadda (LAN/WiFi):** geli IP-ga daabacaha iyo port 9100 (inta badan). Ka hel IP-ga boggaga self-test ee daabacaha.
2. **Daabacaha USB:** ku xidh kombiyuutarka server-ka, dooro "Daabacaha nidaamka", geli magaca daabacaha.
   Windows: daabacaha "Share" ka dhig isla magacaas. Linux/macOS: magaca CUPS (`lpstat -p`).
3. Dooro ballaarka (58/80mm), "Daabac si toos ah", iyo "Fur sanduuqa lacagta", kadibna **Kaydi** iyo **Tijaabi daabacaadda**.
- **Sanduuqa lacagta** waa inuu ku xidhnaadaa daabacaha (dekedda RJ11/RJ12 ee daabacaha); daabacaha ayaa furaya marka iib kaash ah la dhammeeyo.
- Fur sanduuqa iyada oo aan iib jirin: kaliya Supervisor (diiwaan ayaa la hayaa - "Furitaannadii ugu dambeeyay").
- Haddii daabacaha ka fashilmo, app-ku wuxuu furaa daabacaadda caadiga ah ee browser-ka (wax lama lumin).
- Rasiidada: iib, amaah (leh saxiixa macmiilka), iyo bixinta deynta. Dhammaan waxay leeyihiin Daabac + PDF.

## HTTPS (loo baahan yahay PWA iyo offline buuxa ee aaladaha LAN)
1. Ku bilow server-ka: `npm run start:https` (waxay abuuraysaa shahaado gaar ah; HTTPS port 3443, HTTP 3001 sidii hore).
2. Aalad kasta (tablet/taleefan/kombiyuutar): fur `http://IP-server:3001/install-cert`, soo deji shahaadada oo ku rakib sida bogga ku qoran (hal mar).
3. Kadib isticmaal `https://IP-server:3443`.
- Shahaadada waxaa lagu keydiyaa `server/data/certs/`. **`ca-key.pem` ha la wadaagin** - kaliya aaladaha dukaankaaga ku rakib CA-ga.
- Haddii IP-ga server-ka isbeddelo, shahaadada waa la cusboonaysiiyaa marka server-ka dib loo bilaabo (aalad kasta CA-ga hore ayuu ku sii kalsoonaan doonaa).
- Magacyo dheeri ah: `HTTPS_HOSTS=pos.local,192.168.1.10 npm run start:https`.

## Daabacaadda browser-ka
Haddii daabacaha toos ah aan la habayn: daabacaadda 80mm ee caadiga ah ee browser-ka (driver-ka OS).
