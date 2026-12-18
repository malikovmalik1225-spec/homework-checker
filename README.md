# Uyga vazifa — Homework Checker

O'qituvchi uyga vazifa beradi, o'quvchi bajaradi, ilova **o'zi tekshirib, baho qo'yadi**.
Telefon (Android, iPhone) va laptopga (Windows, Mac) ilova sifatida o'rnatiladi (PWA).

## Imkoniyatlar

**O'qituvchi**
- Sinf yaratadi va 6 belgili sinf kodini o'quvchilarga beradi
- Vazifa qo'shadi: test savollari (A–F) va qisqa javobli savollar (son yoki so'z)
- **Javoblar kalitini tez kiritish**: `A C B D 24 Toshkent` deb yozsa, savollar o'zi yaratiladi — darslik yoki qog'ozdagi topshiriqlar uchun qulay
- Topshirish muddatini belgilaydi; to'g'ri javoblarni o'quvchiga ko'rsatish yoki ko'rsatmaslikni tanlaydi
- Natijalar jadvali: ball, foiz, 5 ballik baho; har bir savolni sinfning necha foizi to'g'ri yechgani
- Natijalarni Excel'ga (CSV) yuklab oladi
- Javob kalitida xato bo'lsa tuzatadi — topshirilgan barcha ishlar avtomatik qayta tekshiriladi
- O'quvchiga vazifani qayta topshirishga ruxsat beradi
- O'quvchi parolini unutsa, bir tugma bilan yangi parol beradi

**Lug'at (so'z yodlash)**
- O'qituvchi so'zlar ro'yxatini yopishtiradi: `apple - olma`, `to run - yugurmoq, chopmoq` yoki Excel'dan ikki ustun
- Ilova o'zi test tuzadi: o'quvchi tarjimani **yozadi** yoki **variantdan tanlaydi**; yo'nalish: so'z → tarjima, tarjima → so'z yoki aralash
- 13 ta til: ingliz, rus, nemis, fransuz, arab, turk, koreys, xitoy, yapon, ispan, qozoq, tojik, o'zbek
- O'quvchi testdan oldin so'zlarni **kartochkalarda yodlaydi** («Bilaman» / «Bilmayman» — bilinmagan so'z yana chiqadi), talaffuzini eshitadi

**O'quvchi**
- Login-parol bilan kiradi, sinf kodi orqali sinfga qo'shiladi
- Vazifalarini ko'radi: bajarilmagan, tekshirilgan, muddati o'tgan
- Javoblari qurilmada saqlanib turadi (ilova yopilsa ham yo'qolmaydi)
- Topshirgan zahoti bahosini va qaysi savolda xato qilganini ko'radi
- O'z parolini o'zgartiradi (boshqa qurilmalardagi kirishlar bekor bo'ladi)

**Tekshirish qoidalari (qisqa javob)**
- Katta-kichik harf, ortiqcha bo'sh joy farq qilmaydi; `oʻ`, `o‘`, `o'` bir xil hisoblanadi
- Sonlar qiymati bo'yicha solishtiriladi: `0,5` = `0.5` = `1/2`, `1 000` = `1000`
- Bir nechta to'g'ri variant berish mumkin (`;` bilan ajratiladi)
- Baho: 86%+ → 5, 71%+ → 4, 56%+ → 3, qolgani → 2 (`src/grading.js` dagi `percentToMark`)

## Kompyuterda ishga tushirish

Kerak: [Node.js](https://nodejs.org) 20.12 yoki yangiroq, MongoDB (lokal yoki bepul [MongoDB Atlas](https://www.mongodb.com/atlas)).

```bash
npm install
cp .env.example .env   # so'ng .env ichidagi MONGODB_URI va JWT_SECRET ni to'ldiring
npm start
```

Brauzerda `http://localhost:3000` ni oching.

## Internetga joylash (Render + MongoDB Atlas)

1. MongoDB Atlas'da bepul klaster oching, ulanish manzilini (`mongodb+srv://...`) oling.
   *Network Access* bo'limida `0.0.0.0/0` ga ruxsat bering.
2. [Render](https://render.com) → *New Web Service* → shu GitHub reposini tanlang.
   - Build command: `npm install`
   - Start command: `npm start`
   - Environment: `MONGODB_URI` (Atlas manzili) va `JWT_SECRET` (kamida 32 belgili tasodifiy so'z)
3. Render bergan `https://....onrender.com` manzilni o'quvchilarga yuboring.

> Ilovani o'rnatish tugmasi faqat **HTTPS** manzilda chiqadi — Render buni o'zi beradi.

## Telefon va laptopga o'rnatish

- **Android:** Chrome'da saytni oching → «Ilovani o'rnatish» tugmasi yoki menyu → *Install app*
- **iPhone/iPad:** Safari'da oching → «Ulashish» → *Ekranga qo'shish* (Add to Home Screen)
- **Windows/Mac:** Chrome yoki Edge'da manzil qatoridagi o'rnatish belgisini bosing

O'rnatilgan ilova alohida oynada ochiladi va ekranda ikonkasi bo'ladi. Yangilanishlar avtomatik keladi.

## Testlar

```bash
npm test                                              # tekshirish qoidalari va savol generatorlari
TEST_MONGODB_URI=mongodb://127.0.0.1:27017 npm test   # + to'liq API testi (MongoDB kerak)
```

## Tuzilishi

```
server.js              ishga tushirish (MongoDB ga ulanish, port)
src/app.js             Express ilovasi, xatolarni qayta ishlash
src/grading.js         javoblarni tekshirish va baholash
src/validate.js        kiruvchi ma'lumotlarni tekshirish
src/models.js          MongoDB modellari: User, Class, Assignment, Submission
src/routes/            API: auth, classes, assignments, submissions
public/                ilova (HTML, CSS, JS), manifest, service worker, ikonkalar
public/js/generators.js  javoblar kaliti va lug'atdan savollar yaratish
test/                  testlar
```

## Keyingi bosqichlar

- **Yozma ish va daftar rasmi** — sun'iy intellekt (Claude API) tekshirib, izoh va ball beradi
- **Dasturlash kodi** — o'quvchi kodi testlar bilan avtomatik tekshiriladi
