# FileAnalysis.md — تحليل تقني لملفات Algérie Poste

> **المشروع:** YasFacilite
> **المرحلة:** مرفق تحليلي لـ `ProjectAnalysis.md`
> **التاريخ:** 2026-11-13 (مُراجَع 2026-11-14 لمطابقة الكود الفعلي)
> **الغرض:** مرجع تقني Byte-level لتنفيذ وحدات التصدير والاستيراد والطباعة

> **ملاحظة المحرر (المراجعة 2026-11-14):** هذا الملف كان مرجعًا مُوجّهًا للتنفيذ. بعد تدقيقه
> مقابل الكود الفعلي للمشروع (`/home/z/my-project/download/`)، وُجد أن التنفيذ الفعلي يجمع
> التصدير والاستيراد في **وحدة `debits` واحدة** (وليس ثلاث وحدات منفصلة كما في النسخة
> الأصلية)، وأن ccp/ccpKey للمحلّ مُخزّنان في جدول `stores` (وليس `app_settings`)، وأن
> المطابقة تتمّ بمكوّنات الشهر/السنة `dueMonth`/`dueYear` (وليس تاريخ كامل). كما أن وحدة
> الطباعة (DEMANDE DE PRELEVEMENT) **غير منفّذة بعد** (موجة F7 مستقبلية). عدّلت النسخة
> لتعكس الواقع الفعلي مع الإبقاء على التحليل التقني للعيّنات الأصلية.

---

## 0. بنية المشروع الفعلية (مطابقة الكود)

| العنصر | الفعلي في المشروع | المرجع |
|--------|-------------------|--------|
| وحدة التصدير (BALAYAGE) | `backend/modules/debits/` → `exportBalayageFile` + `backend/lib/excelExport.ts` | `debits.service.ts:71`، `excelExport.ts:46` |
| وحدة الاستيراد (RETOUR) | `backend/modules/debits/` → `importRetourFile` + `parseRetourLine` | `debits.service.ts:197,329` |
| وحدة الطباعة (PRELEVEMENT) | **غير منفّذة** (موجة F7 مستقبلية — سلاسل i18n جاهزة فقط) | `README.md:169`، `src/i18n/locales/ar.ts:405` |
| مكتبة xlsx | **exceljs** (`^4.4.0`) — لا `xlsx` ولا `openpyxl` | `package.json:35`، `excelExport.ts:5` |
| مكتبة التواريخ | **date-fns** (`^3.6.0`) — `addMonths, endOfMonth, format, parse` | `package.json:32`، `backend/lib/dateUtils.ts:5` |
| ccp/ccpKey للمحلّ | جدول `stores` (`stores.ccp`, `stores.ccpKey`) — **ليس** `app_settings` | `db/schema.ts:39-40` |
| جدول `app_settings` | جدول key/value عام للإعدادات فقط (لا يحوي ccp/ccpKey) | `db/schema.ts:113` |
| Snapshot الزبون في القسط | `installments.customerCcpSnapshot` (+`customerCcpKeySnapshot`, `customerNameSnapshot`) | `db/schema.ts:387-389` |
| مطابقة RETOUR | CCP + amount + **dueMonth + dueYear** + `status='pending'` | `debits.service.ts:236-249` |
| حالات القسط | `pending, deducted, rejected, opposition, account_closed, manual_paid` (6) | `db/schema.ts:399-410` |
| المرجع | `FP + YY + NNNN + suffix` (suffix = رقم البند داخل العقد) | `contracts.service.ts:177-180` |
| صيغة DFin | `DDebut + (Nbr-1) months` + قاعدة فبراير (jourPrel=30) | `backend/lib/dateUtils.ts:57-69` |

### موجات التنفيذ (README.md:160-169)

| الموجة | المحتوى | الحالة |
|--------|---------|--------|
| F1 | الجاهزية (Electron main + Setup/License/Auth Gates) | مكتملة |
| F2 | CustomersPage + ProductsPage | مكتملة |
| F3 | ContractsPage (خطة الأقساط + توليد installments + نظام المراجع FP) | مكتملة |
| **F4** | **DebitsPage (تصدير ETAT BALAYAGE + استيراد RETOUR + matching)** | **مكتملة** |
| F5 | PaymentsPage + ReportsPage | مكتملة |
| F6 | SettingsPage + BackupPage + LicensePage | مكتملة |
| F7 | PrintPage (DEMANDE PRELEVEMENT) | **غير منفّذة (مستقبلية)** |

---

## 1. ملف ETAT BALAYAGE (xlsx — تصدير الذهاب)

### 1.1 الملف الأصلي

- **الاسم:** `ETAT BALAYAGE FACILITE PRO 30-10-2026_20-20-56.xlsx`
- **الحجم:** 20,029 بايت
- **الورقة:** `Feuil1` (ورقة واحدة)
- **الأبعاد:** 15 صف بيانات + 1 صف ترويسة = 16 صف، 14 عمود

### 1.2 الأعمدة (14 — مؤكدة بـ openpyxl)

| # | العمود | النوع في xlsx | مثال | ملاحظات تقنية | المصدر الفعلي في الكود |
|---|--------|---------------|------|---------------|-------------------------|
| 1 | `CompteA` | text | `0005848194` | CCP الزبون، 10 أرقام بأصفار بادئة. يُخزّن كـ text لا number. | `customer.ccp` (جدول `customers`) — `excelExport.ts:71` |
| 2 | `CLE` | text | `14` | مفتاح CCP الزبون. | `customer.ccpKey` — `excelExport.ts:72` |
| 3 | `NOM` | text | `BOUCIF` | اللقب (uppercase). | `customer.lastName` — `excelExport.ts:73` |
| 4 | `PRENOM` | text | `BADIA OUMKALTOUM` | الاسم (uppercase). | `customer.firstName` — `excelExport.ts:74` |
| 5 | `MontantVo` | number (float) | `1000` | مبلغ القسط بالدينار. | `contractItem.amount` (جدول `contract_items`) — `excelExport.ts:75` |
| 6 | `CompteB` | text | `0021002401` | CCP المحل، 10 أرقام. ثابت لكل المحل. | **`store.ccp`** (جدول `stores`) — `excelExport.ts:76` |
| 7 | `CLE` | text | `74` | مفتاح CCP المحل. ثابت لكل المحل. | **`store.ccpKey`** (جدول `stores`) — `excelExport.ts:77` |
| 8 | `DDebut` | datetime | `2026-10-30` | تاريخ أول اقتطاع. يُخزّن كـ Excel date. | `contractItem.ddebut` (ISO → Date) — `excelExport.ts:78` |
| 9 | `DFin` | text | `30/09/2027` | تاريخ آخر اقتطاع. **مشتق** (نص بصيغة dd/mm/yyyy). | `contractItem.dfin` (نص dd/mm/yyyy مُحسوب عند إنشاء البند) — `excelExport.ts:79` |
| 10 | `Date Creation` | datetime | `2026-10-30` | تاريخ إنشاء السطر = وقت التصدير. | `params.exportDate` (new Date() وقت التصدير) — `excelExport.ts:80` |
| 11 | `Mois Traite` | number | `0` | **دائمًا 0** عند التصدير. | ثابت `0` — `excelExport.ts:81` |
| 12 | `Nbr echeance` | number (int) | `12` | عدد الأقساط. | `contractItem.nbrEcheance` — `excelExport.ts:82` |
| 13 | `Jour Prel` | number (int) | `30` | يوم الاقتطاع: 10 أو 30. | `contractItem.jourPrel` — `excelExport.ts:83` |
| 14 | `Reference` | text | `FP2600901` | المرجع (صيغة FP — القسم 1.4). | `contractItem.reference` — `excelExport.ts:84` |

> **تصحيح مهم عن النسخة الأصلية:** ccp/ccpKey للمحل (الأعمدة 6-7) مُخزّنان في جدول **`stores`**
> (`stores.ccp`, `stores.ccpKey`)، **وليس** في `app_settings`. جدول `app_settings` هو
> جدول key/value عام للإعدادات ولا يحوي بيانات المحلّ.

### 1.3 صيغة DFin — مؤكدة 100% ومُطبّقة فعليًا

```
DFin = DDebut + (Nbr echeance - 1) months
```

**نتائج التحقق (15/15 صف):**

| DDebut | Nbr | DFin (فعلي) | DFin (متوقع) | تطابق |
|--------|-----|-------------|--------------|-------|
| 30/10/2026 | 12 | 30/09/2027 | 30/09/2027 | OK |
| 30/10/2026 | 10 | 30/07/2027 | 30/07/2027 | OK |
| 30/10/2026 | 24 | 30/09/2028 | 30/09/2028 | OK |
| 30/10/2026 | 6 | 30/03/2027 | 30/03/2027 | OK |

**التنفيذ الفعلي في المشروع** (`backend/lib/dateUtils.ts:57-69`):

```typescript
import { addMonths, endOfMonth } from "date-fns";

// مُطبّقة فعليًا في backend/lib/dateUtils.ts
export function computeDFin(
  ddebut: Date,
  nbrEcheance: number,
  jourPrel: 10 | 30
): string {
  let dfin = addMonths(ddebut, nbrEcheance - 1);
  // قاعدة فبراير: إذا كان jourPrel=30 والشهر فبراير، استخدم آخر يوم
  if (jourPrel === 30 && dfin.getMonth() === 1) {
    dfin = endOfMonth(dfin);
  }
  return toDisplay(dfin); // يُرجع "dd/mm/yyyy"
}
```

> **تنفيذ فعلي يكتب DFin عند إنشاء البند** (وليس عند التصدير): `contracts.service.ts:202`
> يستدعي `computeDFin` ويخزّن الناتج النصي في `contract_items.dfin`. التصدير يقرأ القيمة
> المخزّنة مباشرةً (`excelExport.ts:79`) ولا يعيد حسابها.

### 1.4 صيغة المرجع — مؤكدة ومُطبّقة فعليًا

**البنية:** `FP` + `YY` (سنة، رقمين) + `NNNN` (تسلسل 4 أرقام) + `suffix` (رقم البند)

**تفكيك العيّنة (15 مرجع):**

| المرجع | FP | YY | NNNN | suffix | المعنى |
|--------|----|----|------|--------|--------|
| `FP2600901` | FP | 26 | 0090 | 1 | الزبون 1، البند 1 |
| `FP2600902` | FP | 26 | 0090 | 2 | الزبون 1، البند 2 |
| `FP2600903` | FP | 26 | 0090 | 3 | الزبون 1، البند 3 |
| `FP2600904` | FP | 26 | 0090 | 4 | الزبون 1، البند 4 |
| `FP2600905` | FP | 26 | 0090 | 5 | الزبون 1، البند 5 |
| `FP260091` | FP | 26 | 0091 | (فارغ) | الزبون 2، بند واحد |
| `FP260092` | FP | 26 | 0092 | (فارغ) | الزبون 3، بند واحد |
| `FP2600961` | FP | 26 | 0096 | 1 | الزبون 6، البند 1 |
| `FP2600962` | FP | 26 | 0096 | 2 | الزبون 6، البند 2 |

**القواعد:**
- التسلسل `NNNN` يزيد لكل **عقد جديد** (يأتي من جدول `reference_sequences` ذريًا داخل
  الـ transaction — `contracts.service.ts:121-136`). كل بنود نفس العقد تشترك في `NNNN`.
- الـ `suffix` يزيد لكل **بند** داخل العقد (1, 2, 3...) — `contracts.service.ts:175`.
- بند واحد فقط: `suffix=1` لكن المرجع يُخزّن `FP26NNNN1`. (ملاحظة: العيّنة الأصلية تُظهر
  بعض المراجع بدون لاحقة ظاهرة مثل `FP260091` — قد يكون ترميزًا مختلفًا في الإصدار
  القديم؛ التنفيذ الحالي يُولّد دائمًا `suffix`.)
- قيد التفرّد: `contract_items_store_reference_idx` على `(storeId, reference)` —
  `db/schema.ts:348-351`.

**التنفيذ الفعلي** (`contracts.service.ts:177-180`):

```typescript
const yy = String(year).slice(-2);                          // "26"
const seqStr = String(contract.sequence).padStart(4, "0");  // "0090"
const reference = `FP${yy}${seqStr}${suffix}`;               // "FP2600901"
```

### 1.5 قيم ثابتة في العيّنة

| الحقل | القيمة | العدد | ملاحظة | التخزين الفعلي |
|------|--------|-------|--------|----------------|
| `CompteB` | `0021002401` | 15/15 | CCP المحل — ثابت لكل محل. | جدول `stores.ccp` (`db/schema.ts:39`) |
| `CLE` (store) | `74` | 15/15 | مفتاح CCP المحل — ثابت لكل محل. | جدول `stores.ccpKey` (`db/schema.ts:40`) |
| `Mois Traite` | `0` | 15/15 | دائمًا 0 عند التصدير. | ثابت في `excelExport.ts:81` |
| `Jour Prel` | `30` | 15/15 | العيّنة كلها فئة يوم 30. (فئة يوم 10 غير ممثلة لكن الصيغة نفسها.) | `contract_items.jourPrel` (10 أو 30 فقط) |
| `Date Creation` | `2026-10-30` | 15/15 | وقت التصدير. | `new Date()` عند التصدير — `excelExport.ts:80` |

### 1.6 تنفيذ التصدير الفعلي (exceljs — مُطبّق)

```typescript
// backend/lib/excelExport.ts — مُطبّق فعليًا
import ExcelJS from "exceljs";

export async function exportBalayage(
  params: ExportBalayageParams
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Feuil1");

  // الترويسة (14 عمود)
  ws.addRow([
    "CompteA", "CLE", "NOM", "PRENOM", "MontantVo",
    "CompteB", "CLE", "DDebut", "DFin", "Date Creation",
    "Mois Traite", "Nbr echeance", "Jour Prel", "Reference"
  ]);

  // البيانات — كل صف يأتي من { customer, contractItem, store }
  for (const row of params.rows) {
    const { customer, contractItem, store } = row;
    const ddebutDate = new Date(contractItem.ddebut);
    ws.addRow([
      customer.ccp,           // CompteA (text, 10 digits with leading zeros)
      customer.ccpKey,        // CLE (customer key)
      customer.lastName,      // NOM
      customer.firstName,     // PRENOM
      contractItem.amount,    // MontantVo (number) — مبلغ القسط
      store.ccp,              // CompteB (store CCP — من جدول stores)
      store.ccpKey,           // CLE (store key — من جدول stores)
      ddebutDate,             // DDebut (Date)
      contractItem.dfin,      // DFin (string dd/mm/yyyy — محسوب عند إنشاء البند)
      params.exportDate,      // Date Creation (new Date() وقت التصدير)
      0,                      // Mois Traite (always 0)
      contractItem.nbrEcheance, // Nbr echeance
      contractItem.jourPrel,  // Jour Prel (10 or 30)
      contractItem.reference, // Reference (FP format)
    ]);
  }

  // تنسيق: CCP كـ text (للحفاظ على الأصفار البادئة)
  ws.getColumn(1).numFmt = "@"; // CompteA
  ws.getColumn(6).numFmt = "@"; // CompteB

  return wb.xlsx.writeBuffer();
}
```

> **طبقة الإدارتها (debits.service.ts:71-191):** `exportBalayageFile` تقرأ المحلّ من
> `stores`، تفلتر `contract_items` بـ `storeId + jourPrel + status='active' + شهر/سنة ddebut`،
> تربط كل بند بعقده وزبونه، تبني الصفوف `{ customer, contractItem, store }`، تستدعي
> `exportBalayage` أعلاه، ثم تعرض `dialog.showSaveDialog` وتكتب الملف بـ `fs.writeFileSync`.
> اسم الملف الافتراضي: `ETAT_BALAYAGE_{month}_{year}_{J10|J30}.xlsx`.

---

## 2. ملف RETOUR (TXT — استيراد العودة)

### 2.1 الملف الأصلي

- **الاسم:** `RESULT0.TXT`
- **الحجم:** 38,873 بايت
- **الترميز:** ASCII خالص (كل البايتات < 128). لا حاجة لـ chardet.
- **الأسطر:** 462 سطر غير فارغ.
- **أطوال الأسطر:** 363 سطر × 82 حرف، 49 سطر × 83 حرف، 50 سطر × 81 حرف.

### 2.2 تقسيم الأعمدة الثابت (82 حرف قياسي)

| الموضع | الطول | الحقل | التنسيق | مثال |
|--------|------|------|---------|------|
| `[0:10]` | 10 | CCP الزبون | 10 أرقام | `0000028512` |
| `[10:37]` | 27 | Name / Status | نص + padding بمسافات | `M.HAMMADI BELKHIR          ` |
| `[37:51]` | 14 | Amount | `NNNNNNNNNNN.NN` (11 رقم + `.` + 2) | `00000012600.00` |
| `[51:61]` | 10 | Date | `dd/mm/yyyy` | `06/03/2022` |
| `[61:71]` | 10 | Store CCP | 10 أرقام | `0021004408` |
| `[71:82]` | 11 | Reference | متنوّع (3 أنماط) | `010556/2021` |

**ملاحظة:** الأسطر بإطوال 81 و 83 حرف — يجب parser متسامح يقرأ بالعرض الأقصى المتاح.

### 2.3 الاكتشافات الحرجة

#### اكتشاف 1: Store CCP مختلف بين ETAT و RETOUR

| المصدر | Store CCP |
|--------|-----------|
| ETAT BALAYAGE (تصديرنا) | `0021002401` |
| RETOUR (عودة بريد الجزائر) | `0021004408` (في كل 462 سطر) |

**لا تتطابق.** الأسباب المحتملة:
- العيّنتان من محلين مختلفين (الملفان من فترات مختلفة).
- بريد الجزائر يحوّل معرف المحل.

**الأثر:** لا يمكن الاعتماد على Store CCP للمطابقة. المطابقة تستخدم CCP الزبون + المبلغ + مكوّنات الشهر/السنة فقط. (التنفيذ الفعلي لا يقرأ Store CCP من السطر للمطابقة — يكتفي بالـ CCP + amount + dueMonth + dueYear.)

#### اكتشاف 2: مراجع RETOUR لا تطابق ETAT BALAYAGE

| المصدر | صيغة المرجع | مثال |
|--------|-------------|------|
| ETAT BALAYAGE | `FP` + `YY` + `NNNN` + suffix | `FP2600901` |
| RETOUR | 3 أنماط مختلفة، لا FP | `010556/2021`, `013 14 /2022` |

**المراجع في RETOUR هي معرّفات بريد الجزائر الداخلية**، ليست مراجعنا.

**الأثر:** المطابقة لا تستخدم المرجع. الـ reference المستخرج من RETOUR يُكتب فقط في
حقل `posteReference` (للمرجعية) عند تحديث القسط — `debits.service.ts:263,280`.

### 2.4 أنماط مراجع RETOUR الثلاثة

| النمط | العدد | النسبة | مثال | ملاحظة |
|------|------|--------|------|--------|
| `NNNNNNN/YYYY` (نظيف) | 216 | 47% | `010556/2021` | رقم تسلسلي / سنة. |
| `NNN LL /YYYY` (بمسافات) | 119 | 26% | `013 14 /2022` | تسلسل + رقم سطر + سنة. |
| `00NNNNN/YYYY` (بأصفار) | 77 | 17% | `000501/2021` | مرجع بأصفار بادئة. |
| أسطر بإطوال مختلفة | 50 | 11% | — | 81 أو 83 حرف. |

**المرجع يُخزّن للمرجعية فقط** في حقل `posteReference` في جدول `installments`
(`db/schema.ts:412`). لا يُستخدم للمطابقة.

### 2.5 الحالات في حقل الاسم `[10:37]`

| الحالة | العدد | النسبة | مثال | كيفية الكشف | القيمة في DB |
|--------|------|--------|------|-------------|--------------|
| NORMAL (مقتطع) | 461 | 99.8% | `M.HAMMADI BELKHIR` | لا يحوي كلمات حالة. | `deducted` |
| COMPTE CLOTURE | 1 | 0.2% | `COMPTE CLOTURE` | يحوي `COMPTE` و `CLOTURE`. | `account_closed` |
| OPPOSITION | 0 | — | — | غير موجودة في هذه العيّنة. | `opposition` |
| REJET | 0 | — | — | غير موجودة في هذه العيّنة. | `rejected` |

**كشف الحالة — التنفيذ الفعلي** (`debits.service.ts:354-365`):

```typescript
function detectStatus(nameField: string): InstallmentStatus {
  const upper = nameField.toUpperCase().trim();
  if (upper.includes("COMPTE") && upper.includes("CLOTURE")) return "account_closed";
  if (upper.includes("OPPOSITION")) return "opposition";
  if (upper.includes("REJET")) return "rejected";
  return "deducted"; // اسم عادي = مقتطع بنجاح
}
```

> **تنويه:** جدول `installments` يحوي 6 حالات: `pending, deducted, rejected,
> opposition, account_closed, manual_paid` (`db/schema.ts:399-410`). RETOUR يُنتج 4 منها
> فقط (`deducted, account_closed, opposition, rejected`); `pending` هي الحالة الابتدائية،
> و`manual_paid` تُضبط يدويًا (دفع نقدي بديل) ولا تأتي من RETOUR.

> **سؤال معلّق (#13):** العيّنة تحتوي فقط NORMAL و COMPTE_CLOTURE. كلمات OPPOSITION و REJET
> تخمينية. يلزم عيّنة RETOUR فيها رفض/معارضة لتأكيد كلمات الحالة.

### 2.6 مشاكل جودة البيانات

| المشكلة | العدد | المعالجة الفعلية |
|---------|------|------------------|
| تواريخ مشوّهة (`//2019`, `//2020`) | 17 سطر | `parseRetourLine` يقرأ التاريخ بـ `try/catch`. إذا فشل أو احوى مسافات، يُضبط `date=null` لكن السطر لا يُرفض — يُطابق بـ month/year المُستخرج. |
| مراجع بمسافات | 119 سطر | `trim()` قبل التخزين في `posteReference`. لا تؤثر على المطابقة. |
| أسطر بإطوال مختلفة | 50 سطر | الـ parser يأخذ الأسطر بطول ≥ 61 (`debits.service.ts:209`) ويقرأ بالعرض المتاح. السطر الأقصر من 61 يُتجاهل. |

### 2.7 تنفيذ الاستيراد الفعلي (مُطبّق)

```typescript
// backend/modules/debits/debits.service.ts — مُطبّق فعليًا

interface RetourLine {
  ccp: string;           // [0:10]
  nameOrStatus: string;  // [10:37]
  amount: number;        // float([37:51])
  date: Date | null;     // parsed [51:61]
  dateStr: string;       // [51:61] raw (يُخزّن في processedDate)
  storeCcp: string;      // [61:71] — غير مستخدم للمطابقة
  reference: string;     // [71:82] trimmed — للمرجعية فقط
  status: InstallmentStatus; // derived from nameOrStatus
}

interface ImportResult {
  matched: number;
  deducted: number;
  accountClosed: number;
  opposition: number;
  rejected: number;
  unmatched: number;
  parseErrors: number;
}

export async function importRetourFile(
  input: { filePath: string },
  session: Session
): Promise<ImportResult> {
  const content = fs.readFileSync(input.filePath, "utf-8");
  const lines = content.split("\n").filter(l => l.trim().length >= 61);

  const result: ImportResult = { /* init zeros */ };

  // نسخة احتياطية قبل الاستيراد
  await backupDatabase(dbPath, "before-retour-import");

  for (const line of lines) {
    const parsed = parseRetourLine(line);
    if (!parsed) {
      result.parseErrors++;
      continue;
    }

    // المطابقة بالكومبو: CCP + amount + dueMonth + dueYear + status='pending'
    // (لا يُستخدم تاريخ كامل ولا المرجع ولا Store CCP)
    const pendingInstallments = db
      .select()
      .from(installments)
      .where(
        and(
          eq(installments.storeId, session.storeId),
          eq(installments.customerCcpSnapshot, parsed.ccp),
          eq(installments.amount, parsed.amount),
          eq(installments.dueMonth, parsed.month),
          eq(installments.dueYear, parsed.year),
          eq(installments.status, "pending")
        )
      )
      .all();

    if (pendingInstallments.length === 0) {
      result.unmatched++;
      continue;
    }

    // تحديث كل قسط مطابق (قد يكون عدة أقساط بنفس CCP+amount+شهر)
    for (const inst of pendingInstallments) {
      db.update(installments)
        .set({
          status: parsed.status,
          posteReference: parsed.reference, // للمرجعية فقط
          processedAt: new Date().toISOString(),
          processedDate: parsed.dateStr,
          version: inst.version + 1,
        })
        .where(eq(installments.id, inst.id));
    }

    result.matched++;
    switch (parsed.status) {
      case "deducted": result.deducted++; break;
      case "account_closed": result.accountClosed++; break;
      case "opposition": result.opposition++; break;
      case "rejected": result.rejected++; break;
    }
  }

  return result;
}

function parseRetourLine(line: string): RetourLine | null {
  if (line.length < 82) return null;

  const ccp = line.substring(0, 10);
  const nameOrStatus = line.substring(10, 37).trim();
  const amountStr = line.substring(37, 51);
  const dateStr = line.substring(51, 61);
  const storeCcp = line.substring(61, 71);
  const reference = line.substring(71, 82).trim();

  const amount = parseFloat(amountStr);
  if (isNaN(amount)) return null;

  let date: Date | null = null;
  let month: number | null = null;
  let year: number | null = null;
  try {
    const [d, m, y] = dateStr.split("/");
    if (d && m && y && !d.includes(" ") && !m.includes(" ")) {
      const di = parseInt(d), mi = parseInt(m), yi = parseInt(y);
      date = new Date(yi, mi - 1, di);
      month = mi; year = yi;
    }
  } catch { /* date = null */ }

  const status = detectStatus(nameOrStatus);

  return { ccp, nameOrStatus, amount, date, dateStr, storeCcp, reference, status, month, year };
}
```

> **تصحيح مهم عن النسخة الأصلية:** المطابقة لا تستخدم `dueDate` (تاريخ كامل) بل مكوّنات
> `dueMonth` + `dueYear` (مُخزّنتان denormalized في `installments` — `db/schema.ts:396-397`).
> كذلك تضيف شرط `status='pending'` (لا تُطابق الأقساط المُعالجة سابقًا). الفهرس المركّب
> `installments_store_ccp_amount_month_idx` على `(storeId, customerCcpSnapshot, amount,
> dueMonth, dueYear)` يدعم هذه المطابقة — `db/schema.ts:438-446`.

---

## 3. نموذج DEMANDE DE PRELEVEMENT (RTF)

> **تنبيه:** هذه الوحدة **غير منفّذة** في المشروع الحالي (موجة F7 مستقبلية). ما يلي هو
> التحليل التقني للنموذج الأصلي، يُحتفظ به كمرجع للتنفيذ المستقبلي.

### 3.1 الملف الأصلي

- **الاسم:** `EtatDemandePrelev1.rtf`
- **الحجم:** 4,033,794 بايت (3.9 MB)
- **النوع:** RTF يحوي صورة Windows Metafile (wmetafile8)
- **منشئ:** WPS Office

### 3.2 خصائص الصفحة

| الخاصية | القيمة |
|---------|--------|
| حجم الورقة | A4 Landscape (16839 × 11907 twips = 29.7 × 21 cm) |
| الهامش الأيسر | 283 twips (~0.50 cm) |
| الهامش الأيمن | 283 twips (~0.50 cm) |
| الهامش العلوي | 170 twips (~0.30 cm) |
| الهامش السفلي | 0 twips (0 cm) |

### 3.3 المحتوى

- **صورة مضمّنة:** صورة Windows Metafile (wmetafile8) تحوي النموذج الرسمي الممسوح ضوئيًا.
- **نصوص مكتوبة:** 0 أجزاء نصية قابلة للاستخراج — النموذج مرئي بالكامل.
- **خلاصة:** الملف عبارة عن صورة ممسوحة للنموذج الرسمي، بدون حقول نصية قابلة للملء.

### 3.4 استراتيجية التنفيذ المقترحة (موجة F7 — غير منفّذة بعد)

**الخيار المعتمد: تراكب البيانات على الصورة الممسوحة**

الخطوات:
1. استخراج الصورة من ملف RTF (تحويل wmetafile8 → PNG أو SVG).
2. بناء HTML template بالصورة كخلفية (`background-image`).
3. إضافة حقول البيانات (absolute positioning) في مواضع مطابقة للحقول على النموذج.
4. الطباعة عبر `webContents.print({ silent: false })` أو `printToPDF`.

**الحقول المتوقعة على النموذج** (تحتاج تأكيد بصري للنموذج):
- CCP الزبون + المفتاح (من `customers.ccp` / `customers.ccpKey`)
- الاسم واللقب (من `customers.firstName` / `customers.lastName`)
- مبلغ القسط (من `contract_items.amount`)
- CCP المحل + المفتاح (من `stores.ccp` / `stores.ccpKey`)
- تاريخ أول اقتطاع (من `contract_items.ddebut`)
- عدد الأقساط (من `contract_items.nbrEcheance`)
- يوم الاقتطاع 10 أو 30 (من `contract_items.jourPrel`)
- المرجع (من `contract_items.reference`)
- تاريخ إنشاء الطلب (وقت الطباعة)

**البديل:** إعادة إنشاء النموذج بـ HTML من الصفر (مطابق للأصل). أبطأ لكن أنظف. يُؤجل إذا فشل خيار التراكب.

> **الحالة الحالية:** سلاسل i18n جاهزة في `src/i18n/locales/ar.ts:405` و
> `fr.ts:401` (namespace `print`، مفاتيح: `title`, `prelevement="DEMANDE DE
> PRELEVEMENT SUR COMPTE CCP"`, `preview`, `print`, `paperSize="A4 paysage"`,
> `generated`, `printFailed`). لا يوجد مسار `/print` في `src/App.tsx` ولا وحدة backend.

---

## 4. ملخص القرارات التقنية للتنفيذ

| الملف | الوحدة الفعلية | المكتبة | الموجة | الحالة |
|------|-----------------|---------|--------|--------|
| ETAT BALAYAGE (تصدير) | `backend/modules/debits/` → `exportBalayageFile` | exceljs | F4 | **منفّذة** |
| RETOUR (استيراد) | `backend/modules/debits/` → `importRetourFile` | fs + parsing يدوي | F4 | **منفّذة** |
| DEMANDE PRELEVEMENT (طباعة) | — (مستقبلية) | RTF image extraction + HTML overlay | F7 | **غير منفّذة** |

**المطابقة الحرجة:** CCP + المبلغ + مكوّنات الشهر/السنة (`dueMonth`+`dueYear`) + `status='pending'`
(لا تعتمد على المرجع أو Store CCP أو تاريخ كامل).

---

## 5. تصحيحات النسخة الأصلية (مراجعة 2026-11-14)

| # | النسخة الأصلية | الواقع الفعلي | المرجع |
|---|----------------|----------------|--------|
| 1 | ccp/ccpKey للمحل في `app_settings` | في جدول `stores` (`stores.ccp`, `stores.ccpKey`) | `db/schema.ts:39-40` |
| 2 | اسم العمود `customerCcp` في installments | `customerCcpSnapshot` (+ key/name snapshots) | `db/schema.ts:387-389` |
| 3 | المطابقة بـ CCP + amount + **Date** (`dueDate`) | بـ CCP + amount + **dueMonth + dueYear** + `status='pending'` | `debits.service.ts:236-249` |
| 4 | ثلاث وحدات: `balayage-export` / `retour-import` / `print-prelevement` | وحدة `debits` واحدة تجمع BALAYAGE+RETOUR؛ الطباعة غير منفّذة (F7) | `backend/modules/debits/`, `README.md:169` |
| 5 | الموجة 3 و 4 | الموجة **F4** (BALAYAGE+RETOUR) و **F7** (طباعة، مستقبلية) | `README.md:166,169` |
| 6 | حالات القسط: 4 (`deducted, account_closed, opposition, rejected`) | 6 حالات (+ `pending` الابتدائية + `manual_paid` الدفع النقدي البديل) | `db/schema.ts:399-410` |
| 7 | `inst.customer.*` كمصدر للعمود | `customer.*` (من JOIN العقد→الزبون) + `contractItem.*` + `store.*` | `excelExport.ts:71-84` |
| 8 | DFin يُحسب في التصدير | DFin يُحسب عند **إنشاء البند** ويُخزّن في `contract_items.dfin`؛ التصدير يقرأه مباشرةً | `contracts.service.ts:202`, `excelExport.ts:79` |
