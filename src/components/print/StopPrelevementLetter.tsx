// frontend/src/components/print/StopPrelevementLetter.tsx
// YasFacilite — رسالة "توقيف عملية الاقتطاع" الموجّهة إلى مدير المركز المالي الجهوي لبريد الجزائر.
//
// مطابقة لنموذج الرسالة الورقية: صفحة A4 عمودية، نص عربي (RTL) وجدول لاتيني (LTR) بالأعمدة:
//   CompteA | CLE | NOM | PRENOM | N° Contrat | Montant mensuel
// عمود «N° Contrat» يعرض رقم العقد الموقوف (ref = FP + YY + NNNN) —
// ضروري لتمييز صفوف عدة عقود لنفس الزبون؛ الصف اليدوي (زبون بلا عقد)
// يعرض «—». وعمود المبلغ يعرض الدفع المتبقي على العقد المختار لكل زبون
// (يُحسب في useStopPrelevement من payments:getCustomerContracts).
//
// الطباعة: استعمل <StopPrelevementPrintPortal data={...} /> بجانب المعاينة؛ يُلحق نسخة
// الطباعة بـ <body> داخل .sp-print-portal، وCSS يُخفي كل ما عداها عند window.print().
//
// ملاحظة @page: قاعدة @page عالمية على مستوى المستند (لا يمكن تقييدها بعنصر)،
// وPrelevementForm.css يضبط A4 landscape لنموذج الاقتطاع الرسمي. لذلك تُحقن
// قاعدة portrait ديناميكيًا في StopPrelevementPrintPortal ما دام هذا المكوّن
// محمّلًا (وضع توقيف الاقتطاع) — آخر قاعدة في ترتيب المستند تفوز فلا تداخل.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./StopPrelevementLetter.css";

export interface StopPrelevementRow {
  compteA: string;   // رقم CCP (يُعرض بدون أصفار بادئة)
  cle: string;
  nom: string;
  prenom: string;
  contrat?: string;  // رقم العقد الموقوف (ref = FP + YY + NNNN) — غائبة في الصف اليدوي = «—»
  montant: number;   // Montant mensuel — الدفع المتبقي على العقد الموقوف
}

export interface StopPrelevementData {
  // المرسِل (صاحب المحل)
  expediteur: string;     // مثال: الاسم واللقب
  activite?: string;      // مثال: تجارة عتاد الإعلام الآلي
  compteCcp: string;      // الحساب البريدي الجاري، مثال: 0021009510/45 (يُعرض كما هو)
  telephone: string;
  // الرسالة
  ville: string;          // بشار
  date: string;           // yyyy/mm/dd
  destinataire?: string;  // يوجد افتراضي
  objet?: string;         // يوجد افتراضي
  rows: StopPrelevementRow[];
  // اختياري
  showSignature?: boolean;
}

// ------------------------------------------------------------
// النصوص الثابتة
// ------------------------------------------------------------
const DEFAULT_DEST = "مدير المركز المالي الجهوي لبريد الجزائر- بشار -";
const DEFAULT_OBJET = "توقيف عملية الإقتطاع";
const INTRO =
  "لي الشرف العظيم أن أتقدم إلى سيادتكم المحترمة بتقديم طلبي هذا والمتضمن عملية توقيف الإقتطاع لزبائن الواردة أسمائهم في الجدول التالي:";

function stripLeadingZeros(ccp: string): string {
  const s = ccp.replace(/^0+/, "");
  return s === "" ? "0" : s;
}

// ------------------------------------------------------------
// الرسالة الكاملة (صفحة A4 عمودية)
// ------------------------------------------------------------
export function StopPrelevementLetter({ data }: { data: StopPrelevementData }) {
  const dest = data.destinataire?.trim() || DEFAULT_DEST;
  const objet = data.objet?.trim() || DEFAULT_OBJET;

  return (
    <div className="sp-page" dir="rtl" aria-label="طلب توقيف عملية الاقتطاع">
      {/* سطر أعلى: المرسِل (يمين) + المدينة والتاريخ (يسار) */}
      <div className="sp-top">
        <div className="sp-sender">{data.expediteur}</div>
        <div className="sp-date">
          {data.ville}:<span dir="ltr">{data.date}</span>
        </div>
      </div>

      <div className="sp-info">
        {data.activite?.trim() && <p className="sp-line">{data.activite}.</p>}
        <p className="sp-line">
          رقم الحساب البريدي الجاري:<span dir="ltr" className="sp-num">{data.compteCcp}</span>
        </p>
        <p className="sp-line">
          رقم الهاتف :<span dir="ltr" className="sp-num">{data.telephone}</span>
        </p>
      </div>

      <p className="sp-dest">
        <span className="sp-dest-label">إلى السيد :</span> {dest}
      </p>

      <p className="sp-objet">
        <span className="sp-objet-text">الموضوع: {objet}</span>
      </p>

      <p className="sp-intro">{INTRO}</p>

      <table className="sp-table" dir="ltr">
        <colgroup>
          <col className="sp-col-compte" />
          <col className="sp-col-cle" />
          <col className="sp-col-nom" />
          <col className="sp-col-prenom" />
          <col className="sp-col-contrat" />
          <col className="sp-col-montant" />
        </colgroup>
        <thead>
          <tr>
            <th>CompteA</th>
            <th>CLE</th>
            <th>NOM</th>
            <th>PRENOM</th>
            <th>N° Contrat</th>
            <th>Montant mensuel</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r, i) => (
            <tr key={i}>
              <td className="sp-right">{stripLeadingZeros(r.compteA)}</td>
              <td className="sp-right">{r.cle}</td>
              <td>{r.nom}</td>
              <td>{r.prenom}</td>
              <td>{r.contrat?.trim() ? r.contrat : "—"}</td>
              <td className="sp-right">{Math.round(r.montant)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {data.showSignature && <div className="sp-signature">الإمضاء</div>}
    </div>
  );
}

// ------------------------------------------------------------
// نسخة الطباعة: تُلحق بـ <body> وتبقى مخفية على الشاشة
// ------------------------------------------------------------
export function StopPrelevementPrintPortal({ data }: { data: StopPrelevementData }) {
  const [node, setNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    el.className = "sp-print-portal";
    document.body.appendChild(el);
    setNode(el);

    // @page عمودي — تُحقن ديناميكيًا لأن قاعدة @page عالمية على مستوى
    // المستند: PrelevementForm.css يضبط A4 landscape لنموذج الاقتطاع
    // الرسمي، وآخر قاعدة في ترتيب المستند تفوز. الحقن هنا يجعل portrait
    // سارية فقط ما دام وضع توقيف الاقتطاع محمّلًا، وتُزال عند مغادرته
    // فلا تداخل بين النموذجين.
    const style = document.createElement("style");
    style.id = "sp-print-page-style";
    style.textContent = "@page { size: A4 portrait; margin: 0; }";
    document.head.appendChild(style);

    return () => {
      document.body.removeChild(el);
      document.head.removeChild(style);
    };
  }, []);

  return node ? createPortal(<StopPrelevementLetter data={data} />, node) : null;
}

export default StopPrelevementLetter;
