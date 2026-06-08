# ClassQuest Static LIFF Frontend

ชุดนี้คือ frontend ใหม่ตามสเปก 2026-06-08 เพื่อแก้ปัญหา LIFF จอขาว/เว็บไซต์ภายนอก

## ทำไมต้องมีชุดนี้

Google Apps Script `/exec` จะ redirect ไป `script.googleusercontent.com` ทำให้ LINE มองว่า endpoint กลายเป็นเว็บไซต์ภายนอก และ LIFF SDK อาจทำงานใน sandbox iframe ไม่เสถียร

วิธีแก้คือ:

- LIFF Endpoint = static host ที่ไม่ redirect เช่น GitHub Pages, Netlify, Firebase Hosting, Cloudflare Pages
- Apps Script = backend API อย่างเดียว

## ไฟล์สำคัญ

- `index.html` หน้า LIFF หลัก
- `assets/app.js` logic ทั้งระบบ
- `assets/classquest.css` theme RPG + mobile responsive

## ค่าที่ตั้งไว้แล้วใน `assets/app.js`

```js
LIFF_ID = '2010315108-GfQGlC5Q'
API_URL = 'https://script.google.com/macros/s/AKfycbxnlrIlkcVfeASxYTEtKJT9nYpzdinfj1K5ZmINzu97sHQ5z_Fpz0CY4pjBHTjtoGJS-g/exec'
```

## สถานะ Deploy ล่าสุด

Deploy แล้ว:

- GitHub repo: `https://github.com/NTCHWSN/classquest-liff`
- GitHub Pages URL: `https://ntchwsn.github.io/classquest-liff/`
- LIFF Endpoint ของ `2010315108-GfQGlC5Q` ถูกเปลี่ยนเป็น URL นี้แล้ว

## วิธี Deploy แบบง่ายด้วย GitHub Pages ถ้าต้องทำซ้ำ

1. สร้าง repository ใหม่ เช่น `classquest-liff`
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ขึ้น repo
3. ไปที่ `Settings > Pages`
4. เลือก `Deploy from a branch`
5. เลือก branch `main` และ folder `/root`
6. รอจนได้ URL เช่น `https://username.github.io/classquest-liff/`

## ตั้งค่า LINE LIFF

ไปที่ LINE Developers:

1. Provider `ส่งงานเจ้าค่ะ`
2. LINE Login channel `ClassQuest Bot`
3. LIFF tab
4. เลือก LIFF ID `2010315108-GfQGlC5Q`
5. เปลี่ยน Endpoint URL เป็น URL static host เช่น:

```text
https://username.github.io/classquest-liff/
```

หลังจากนั้น Rich Menu ที่ชี้ไป:

```text
https://liff.line.me/2010315108-GfQGlC5Q/?page=assignments
```

จะเปิด static frontend แล้ว route ไปหน้า `assignments` ได้เอง

## Acceptance Test

- เปิด Rich Menu ใน LINE แล้วไม่ขึ้น "เว็บไซต์ภายนอก"
- หน้าโหลด ไม่จอขาว
- กดเมนูแต่ละช่องแล้วหน้าเปลี่ยนจริง
- นักเรียนลงทะเบียน/ดูงาน/ส่งงานได้
- ครูมอบหมายงาน/ตรวจงาน/ทวงงานได้
