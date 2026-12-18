# การเผยแพร่ (GitHub Pages)

- push ขึ้น `main` → GitHub Actions (`.github/workflows/pages.yml`) build และเผยแพร่อัตโนมัติ
- ที่อยู่เว็บ: https://cornerstone-church-huahin.github.io/church-accounting/

## repo ข้อมูล
- สร้าง repo **Private** ชื่อ `church-accounting-data` (มีไฟล์ README สักไฟล์ เพื่อให้มี branch)
- สร้าง fine-grained token เลือกเฉพาะ repo นั้น สิทธิ์ Contents: Read and write แล้วใส่ที่ ตั้งค่า › เชื่อมต่อออนไลน์ บนเครื่องของแอดมิน

## โดเมนของตัวเอง (boazproperty.com)
- ไฟล์ `public/CNAME` บอก GitHub Pages ว่าใช้โดเมน `boazproperty.com` (ถูกคัดลอกเข้า dist ตอน build)
- ตั้งค่า DNS ที่ผู้ให้บริการโดเมน:
  - `A` ของ `@` ชี้ไป `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` (ทั้ง 4 ค่า)
  - `CNAME` ของ `www` ชี้ไป `cornerstone-church-huahin.github.io`
- GitHub › repo นี้ › Settings › Pages › Custom domain ใส่ `boazproperty.com` แล้วรอเช็ก DNS ผ่าน จึงติ๊ก **Enforce HTTPS**
- แอปใช้ base `./` จึงเปิดได้ทั้งบนโดเมนและที่อยู่เดิมโดยไม่ต้องแก้โค้ด
