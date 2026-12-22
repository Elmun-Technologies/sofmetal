# SOF METAL — lid yig‘uvchi landing (UZ / RU)

Fayllar:
- `index.html` — landing sahifasining o‘zi. Bitta fayl, server kerak emas: istalgan hostingga yuklash mumkin.
- `google-apps-script.gs` — arizalarni qabul qiladi, menejerlarning Telegram guruhiga yuboradi va Google Sheets jadvaliga zaxira sifatida yozadi.

## 1. Arizalarni Telegram guruhga ulash (10 daqiqa)

Ariza saytdan Google Apps Script'ga, u yerdan menejerlarning Telegram guruhiga boradi. Google Sheets jadvali zaxira arxiv bo‘lib xizmat qiladi.

**A. Telegram bot va guruh**
1. Telegram'da **@BotFather** → `/newbot` → bot nomini kiriting. Berilgan **token**ni saqlab qo‘ying.
2. Menejerlar guruhini oching (yoki mavjudini oling) va botni guruhga **a’zo qilib qo‘shing**.
3. Guruhga `/start` deb yozing. Bu kerak: shu xabar orqali skript guruh ID'sini topadi.

**B. Google Apps Script**
4. Yangi **Google Sheet** yarating, nomi masalan «SOF METAL — Arizalar». So‘ng **Kengaytmalar → Apps Script** ni oching.
5. Ochilgan `Code.gs` ichidagi hamma narsani o‘chirib, `google-apps-script.gs` matnini to‘liq joylang → **Save**.
6. Chap menyuda ⚙️ **Project Settings → Script properties → Add script property**:
   - `TG_TOKEN` = bot tokeni
7. Muharrirda tepadagi ro‘yxatdan **`findChatId`** ni tanlab, **▶ Run** bosing:
   - birinchi marta Google ruxsat so‘raydi: **Advanced → Go to … (unsafe) → Allow**;
   - guruh topilsa, `TG_CHAT_ID` avtomatik saqlanadi. Bu "Execution log" da ko‘rinadi.
8. **`testTelegram`** ni tanlab **▶ Run** bosing. Guruhga 🔥 test ariza kelishi va jadvalda «Leads» varag‘i paydo bo‘lishi kerak.

**C. Web App sifatida chiqarish**
9. O‘ng tepada **Deploy → New deployment** → ⚙️ turi: **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
10. **Deploy** → berilgan URL ni nusxalang (`https://script.google.com/macros/s/…/exec`).
11. URL ni `index.html` ichidagi `CONFIG.ENDPOINT` ga qo‘ying (yoki menga yuboring — qo‘yib, GitHub'ga push qilaman).

> Skript kodini keyin o‘zgartirsangiz: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**. Shunda URL o‘zgarmaydi.

**D. Bitta guruh — bir nechta loyiha (Topics)**

Bitta bot va bitta guruhga bir nechta saytning arizalari tushishi mumkin — har bir loyiha o‘z mavzusiga (Topic) yozadi.
1. Telegram guruh → nomini bosing → ✏️ **Изменить** → **Темы (Topics)** ni yoqing → Сохранить.
2. Guruh → **Администраторы** → botni tanlang → **Управление темами** yoqilgan bo‘lsin.
3. Mavzuni guruhda qo‘lda oching (masalan «Sofmetal Lead») — nomi kod boshidagi `TOPIC_NAME` bilan bir xil bo‘lsin. Apps Script'da **`findTopic`** ni ▶ Run qiling — `TG_THREAD_ID` va guruhning yangi ID si o‘zi saqlanadi. (Mavzu topilmasa — mavzu ichiga istalgan xabar yozib, qayta Run qiling. Yoki **`createTopic`** — bot mavzuni o‘zi ochadi.)
   Topics yoqilganda guruh ID si o‘zgaradi — skript yangi ID ni avtomatik topib saqlaydi, `findChatId` ni qayta ishga tushirish shart emas.
4. **`testTelegram`** → test ariza «SOF METAL» mavzusiga kelishi kerak. So‘ng **Manage deployments → ✏️ → New version → Deploy**.
5. Ikkinchi loyiha: o‘sha `TG_TOKEN` va `TG_CHAT_ID` ni (yangi ID ni!) uning Script properties'iga ko‘chiring, `TOPIC_NAME` ni o‘zgartiring va `findTopic` ni ishga tushiring.

Mavzu o‘chirib yuborilsa, arizalar yo‘qolmaydi — umumiy chatga tushadi.

**E. Meta Pixel va Conversions API**

Saytda pixel `1070793921183767` ulangan (SOF METAL biznesi, sofmetal reklama kabineti). Hodisalar: `PageView`, `Lead` (ariza yuborilganda, `eventID` = ariza raqami), `Contact` (telefon bosilganda), shuningdek `FormOpen` / `FormStep` (custom).

Server orqali ham `Lead` yuborish (ixtiyoriy, tavsiya etiladi — blokerlar va iOS to‘sa ham lid Meta'ga yetadi):
1. Events Manager → pixel `1070793921183767` → **Settings** → **Conversions API** → **Generate access token** → nusxalang.
2. Apps Script → Script properties: `META_CAPI_TOKEN` = token.
3. Sinov: `META_TEST_CODE` = Events Manager → **Test events** dagi kod → **`testCapi`** ni Run → Test events'da `Lead` ko‘rinadi → keyin `META_TEST_CODE` ni o‘chiring.
4. **Manage deployments → ✏️ → New version → Deploy**.

**F. SOF METAL CRM'ga ulash (ixtiyoriy)**

Har bir ariza Telegram'dan keyin SOF METAL CRM'ga ham yuboriladi (menejerlar «Сделки»da ko‘radi). Telegram avvalgidek ishlaydi.
1. Kalit kodga allaqachon yozilgan (`DESK_TOKEN_DEFAULT`). U **faqat ariza yaratishga** ruxsat beradi — CRM'ni ko‘rish yoki o‘zgartirish mumkin emas.
2. Apps Script'dagi `Code.gs` ni shu reponing `google-apps-script.gs` bilan almashtiring → **Save**.
3. Sinov: **`testDesk`** ni Run → log'da `CRM: ok` chiqishi kerak (test arizani SOF METAL o‘chiradi).
4. **Manage deployments → ✏️ → New version → Deploy**.

Kalit almashtirilsa: Script properties'ga `DESK_TOKEN` = yangi kalit (koddagisidan ustun). CRM javob bermasa — xato faqat log'ga yoziladi, mijoz uchun forma odatdagidek ishlaydi.
`/exec` havolasini brauzerda ochsangiz, `desk: bor` — kalit qo‘yilgan.

**Guruhga keladigan xabar:**
- ariza raqami, mijoz ismi va kompaniyasi, telefon (Telegram'da bosiladigan bo‘ladi);
- nima kerak, hajm, muddat, yetkazish, izoh, reklama manbasi (utm);
- «✈️ Написать в Telegram» tugmasi: mijozning Telegram'ini raqami orqali ochadi;
- 20+ tonnalik arizalar **🔥 КРУПНЫЙ ОБЪЁМ** belgisi bilan keladi;
- bir raqamdan 30 daqiqa ichida kelgan takroriy ariza guruhga qayta yuborilmaydi (jadvalga «Дубль» deb yoziladi).

> `ENDPOINT` bo‘sh tursa, sahifa DEMO rejimida ishlaydi: forma "yuborildi" deydi, lekin ariza hech qayerga ketmaydi. Reklamani yoqishdan oldin bitta test ariza yuborib, guruhga kelganini tekshiring.

## 2. Meta Pixel

`CONFIG.META_PIXEL_ID` ga pixel ID ni yozing. Sahifa quyidagi hodisalarni yuboradi:
- `PageView` — sahifa ochilganda
- `FormOpen`, `FormStep` (custom) — forma ochilganda va har bir qadamda
- `Lead` — faqat ariza serverga muvaffaqiyatli yetib borgandan keyin. `eventID` = ariza raqami, shuning uchun keyinchalik Conversions API ulansa, hodisalar dublikat bo‘lmaydi.
- `Contact` — telefon raqami bosilganda

Reklamada maqsadni **Leads → Website**, konversiya hodisasini esa **Lead** qilib qo‘ying (Instant Forms o‘rniga).

## 3. Reklama havolalari

Til `?lang=` orqali tanlanadi. UZ va RU auditoriyalariga alohida havola bering:

```
https://SIZNING-DOMEN/?lang=uz&utm_source=facebook&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
https://SIZNING-DOMEN/?lang=ru&utm_source=facebook&utm_campaign={{campaign.name}}&utm_content={{ad.name}}
```

UTM, `fbclid`, `_fbp` va `_fbc` qiymatlari har bir arizaga qo‘shib yuboriladi va jadvalda alohida ustunlarda turadi. Shu orqali qaysi kreativdan qanday sifatli lid kelayotganini ko‘rasiz.

## 4. "Men ariza qoldirmovdim" muammosiga qarshi nima qilingan

| Muammo (FB Instant Form) | Landingdagi yechim |
|---|---|
| Ism va telefon avtomatik to‘ladi, odam bilmay bosib yuboradi | Avval 3 ta savol (nima kerak, hajm, qachon). Telefonni odam o‘zi kiritadi |
| Odam nimaga ariza qoldirganini eslamaydi | Menejer xabarda mahsulot, hajm, muddat va izohni ko‘radi va suhbatni shundan boshlaydi |
| "Men emasman" | Majburiy belgi: *"Arizani o‘zim to‘ldirdim va menejer bog‘lanishiga roziman"* |
| Notanish raqamdan qo‘ng‘iroqni ko‘tarmaydi | Muvaffaqiyat oynasida ariza raqami, kompaniya raqami va **"Kontaktni saqlash"** (vCard) tugmasi chiqadi |
| Noto‘g‘ri yoki soxta raqamlar | +998 niqobi, operator kodini tekshirish, `1111111` / `1234567` kabi raqamlarni rad etish |
| Botlar va spam | Yashirin honeypot maydoni, 3,5 soniyadan tez to‘ldirilgan formalar yuborilmaydi |
| Bir odam bir necha marta yuboradi | 30 daqiqa ichidagi takroriy ariza brauzerda ham, serverda ham bloklanadi ("Дубль" statusi) |
| Kechasi kelgan lid "sovib" qoladi | Ish vaqtidan tashqari: "menejer ertalab 9:00 dan keyin bog‘lanadi" deb yoziladi, Telegram'da 🌙 belgisi chiqadi |

## 5. Hosting

`index.html` ni istalgan statik hostingga yuklang: Netlify, Vercel, Cloudflare Pages yoki oddiy cPanel. Subdomen qulay, masalan `go.sofmetal.uz`.

## 6. Mijoz bilan tasdiqlash kerak bo‘lgan joylar

Barcha ma'lumot sofmetal.uz saytidan olingan (qidiruv natijalari orqali). Sahifani ishga tushirishdan oldin quyidagilarni SOFMETAL bilan bir tekshirib oling:
- Telefon raqam (+998 78 113-79-99), manzil va ish vaqti (Du–Sha, 9:00–19:00)
- Mahsulotlar ro‘yxati va tavsiflar
- Haqiqiy logotip va mahsulot fotosuratlari. Hozir vizual qismdagi metall profillar kod bilan chizilgan.

---

## 2-versiya: yangiliklar

- **Brend:** qizil "Fe 26" logotip, qizil asosiy rang, "SOF METAL" nomi.
- **Hero:** qorong‘i, metall fakturali blok. Asosiy xabar: katta hajm va butun O‘zbekiston, ostida ishonch bildirgan kompaniyalar ro‘yxati. Toshkent vaqti bo‘yicha jonli holat ko‘rsatiladi («Menejerlar onlayn» yoki «ertaga 9:00 dan»).
- **Yangi bo‘limlar:**
  - Mijozlar.
  - Metallurgiya Uyushmasi yig‘ilishi (fotosurat).
  - Geografiya: 14 hudud. Hudud bosilsa, ariza manzil bilan ochiladi.
  - Quruvchilar uchun (B2B). Ariza «Yuridik shaxs» tanlangan holda ochiladi.
- **Forma:**
  - Hajm variantlari yiriklashtirildi: 5 / 20 / 100 / 100+ tonna.
  - Yuridik shaxs tanlansa, «Kompaniya nomi» maydoni chiqadi.
- **Tasdiqlash oynasi:**
  - Menejer qachon qo‘ng‘iroq qilishi aniq ko‘rsatiladi («tez orada» yoki «ertaga soat 9:00 dan keyin»).
  - Katta qizil tugma: rasmiy raqam +998 78 113 79 99.
  - Qo‘ng‘iroqda ariza raqamini aytish bo‘yicha maslahat.
- **Telegram:** 20–100 va 100+ tonnalik arizalar 🔥 «КРУПНЫЙ ОБЪЁМ» belgisi bilan keladi. Jadvalga «Компания» ustuni qo‘shildi.

### Sozlash
- `CONFIG.CALLBACK_MIN`: masalan `15` qo‘ysangiz, ish vaqtida «15 daqiqa ichida qo‘ng‘iroq qiladi» deb yoziladi. Faqat jamoa bu muddatga rioya qila olsa qo‘ying.
- **Rasmlar** (`img/` papkasi, index.html yonida turishi shart):
  - `event-1.jpg`: uyushma yig‘ilishi (bor).
  - `hero.jpg`, `truck.jpg`, `site.jpg`: ixtiyoriy. Fayl bo‘lmasa, metall uslubidagi zaxira fon ko‘rsatiladi.

---

## 3-versiya: mobil va logotiplar

- **Mobil versiya qayta ishlandi** (Instagram/Reels'dan kirish uchun):
  - Birinchi ekranda: sarlavha, «Narxni bilish» tugmasi, qo‘ng‘iroq tugmasi va mijozlar ro‘yxati.
  - Pastki panel faqat hero'dan o‘tgandan keyin chiqadi.
  - Forma pastdan ochiladigan oyna ko‘rinishida; tugmalar doim ko‘rinib turadi.
  - Katalog 2 ustunda.
- **Kalkulyator:** natija bloki oq bo‘lib qolish xatosi tuzatildi.
- **Mijozlar logotiplari** `img/clients/` papkasida turadi. Yangisini qo‘shish uchun faylni shu papkaga joylang va `index.html` dagi `CLIENT_LIST` ro‘yxatida nom yoniga fayl nomini yozing:
  `['UzAuto','uzauto.svg']`.
  SVG yoki shaffof fonli PNG eng yaxshi ishlaydi.
- **Dumaloqchalar olib tashlandi:** ularning o‘rnida armatura vizuali.
- **Rasm qo‘yiladigan joylar** (ixtiyoriy, `img/` ichida):
  - `hero.jpg`: kompyuter hero rasmi;
  - `hero-m.jpg`: mobil hero foni;
  - `truck.jpg`, `site.jpg`, `final.jpg`.

## GitHub Pages
- Repozitoriyda **Settings → Pages → Source: Deploy from a branch → `main` / `(root)`** ni tanlang.
- 1–2 daqiqadan keyin sayt `https://<akkaunt>.github.io/<repo>/` manzilida ochiladi.
