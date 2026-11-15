// frontend/src/components/print/PrelevementForm.tsx
// YasFacilite — نموذج DEMANDE DE PRELEVEMENT SUR COMPTE CCP (Algérie Poste).
//
// مطابق لملف EtatDemandePrelev1.rtf: صفحة A4 landscape من نصفين:
//   • النصف الأيسر : الحقول + "Fait à" + CADRE RESERVE AU CCP (DEMANDE ACCEPTEE / MOTIF DU REJET)
//   • النصف الأيمن : الحقول + النص القانوني + CACHET DE L'APC + "Fait à" + Signature du client
// النموذج رسمي (فرنسي) → LTR دائمًا بغضّ النظر عن لغة الواجهة.
//
// الطباعة: استعمل <PrelevementPrintPortal data={...} /> بجانب المعاينة؛ يُلحق نسخة
// الطباعة بـ <body> داخل #pf-print-portal، وCSS يُخفي كل ما عداها عند window.print().

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import logoUrl from "../../../public/algerie-poste-logo.png";
import "./PrelevementForm.css";

export interface PrelevementFormData {
  // الزبون
  nom: string;
  prenom: string;
  ccpA: string;           // CCP (يُعرض بدون أصفار بادئة كما في الأصل)
  cleA: string;
  // المحل
  ccpB: string;
  cleB: string;
  // خطة الأقساط
  jourPrel: 10 | 30;
  ddebut: string;         // dd-mm-yyyy
  montant: number;
  nbrEcheance: number;
  // الاسم الذي يظهر في النص القانوني ("établis à mon nom par ...")
  beneficiaire?: string;
  // المرجع (غير مطبوع في النموذج الأصلي)
  reference?: string;
  // "Fait à / Le" — فارغة (نقاط) افتراضيًا ليُكتب بخط اليد كما في الأصل
  faitLieu?: string;
  faitDate?: string;
}

// ------------------------------------------------------------
// النصوص الثابتة (منقولة حرفيًا من الملف الأصلي)
// ------------------------------------------------------------
// ملاحظة: "PRELEVEMET" بدون N كما في الملف الأصلي. صحّحها هنا إن أردت.
const TITLE_L1 = "DEMANDE DE PRELEVEMET";
const TITLE_L2 = "SUR COMPTE CCP*";
// الجملة في الملف الأصلي منتهية عند "réalisation de" — أكملها هنا إن لزم.
const ENGAGEMENT =
  "Je m'engage à maintenir sur mon compte ou à y constituer 10 jours avant la date d'échéance une provision suffisante permettant la réalisation de";

const DOTS_LIEU = "..................";
const DOTS_DATE = "............................";
const DOTS_MOTIF = "........................................................................";
const DOTS_MOTIF2 = "..............................................................................................";

// الأصل يعرض 9477350 وليس 0009477350
function stripLeadingZeros(ccp: string): string {
  const s = ccp.replace(/^0+/, "");
  return s === "" ? "0" : s;
}

// ------------------------------------------------------------
// الحقول المشتركة بين النصفين
// ------------------------------------------------------------
function Fields({ data }: { data: PrelevementFormData }) {
  return (
    <>
      <div className="pf-row pf-row-single">
        <div className="pf-label">NOM</div>
        <div className="pf-value pf-value-wide">{data.nom}</div>
      </div>

      <div className="pf-row pf-row-single">
        <div className="pf-label">PRENOM</div>
        <div className="pf-value pf-value-wide">{data.prenom}</div>
      </div>

      <div className="pf-row">
        <div className="pf-label">
          <span>N° DE COMPTE CCP A</span>
          <span>CREDITER</span>
        </div>
        <div className="pf-value">{stripLeadingZeros(data.ccpA)}</div>
        <div className="pf-label">CLE</div>
        <div className="pf-value">{data.cleA}</div>
      </div>

      <div className="pf-row">
        <div className="pf-label">
          <span>N° DE COMPTE CCP A</span>
          <span>DEBITER</span>
        </div>
        <div className="pf-value">{stripLeadingZeros(data.ccpB)}</div>
        <div className="pf-label">CLE</div>
        <div className="pf-value">{data.cleB}</div>
      </div>

      <div className="pf-row">
        <div className="pf-label">
          <span>JOUR DE</span>
          <span>PRELEVEMENT</span>
        </div>
        <div className="pf-value pf-value-wide">{data.jourPrel} DE CHAQUE MOIS</div>
      </div>

      <div className="pf-row">
        <div className="pf-label">
          <span>DATE DEBUT</span>
          <span>PRELEVEMENT</span>
        </div>
        <div className="pf-value pf-value-wide">{data.ddebut}</div>
      </div>

      <div className="pf-row">
        <div className="pf-label">
          <span>MONTANT A</span>
          <span>PRELEVER</span>
        </div>
        <div className="pf-value pf-value-wide">{Math.round(data.montant)}</div>
      </div>

      <div className="pf-row pf-row-single">
        <div className="pf-label">NOMBRE ECHEANCES</div>
        <div className="pf-value pf-value-wide">
          {data.nbrEcheance}
          <span className="pf-fois">FOIS</span>
        </div>
      </div>
    </>
  );
}

function Header() {
  return (
    <>
      <img className="pf-logo" src={logoUrl} alt="Algérie Poste" />
      <div className="pf-title">
        <div>{TITLE_L1}</div>
        <div>{TITLE_L2}</div>
      </div>
    </>
  );
}

// ------------------------------------------------------------
// النموذج الكامل (صفحة A4 landscape)
// ------------------------------------------------------------
export function PrelevementForm({ data }: { data: PrelevementFormData }) {
  const lieu = data.faitLieu?.trim() || DOTS_LIEU;
  const date = data.faitDate?.trim() || DOTS_DATE;
  const benef = (data.beneficiaire || `${data.nom} ${data.prenom}`).trim();

  return (
    <div className="pf-page" aria-label="DEMANDE DE PRELEVEMENT SUR COMPTE CCP">
      {/* ===== النصف الأيسر ===== */}
      <div className="pf-col pf-col-left">
        <Header />
        <Fields data={data} />

        <p className="pf-fait">
          Fait à : {lieu} Le : {date}
        </p>

        <div style={{ height: "8mm" }} />
        <div className="pf-cadre-title">CADRE RESERVE AU CCP</div>
        <div className="pf-accept">
          <span>DEMANDE ACCEPTEE (1)</span>
          <span className="pf-accept-oui">OUI</span>
          <span className="pf-accept-non">NON</span>
        </div>
        <div className="pf-motif">MOTIF DU REJET {DOTS_MOTIF}</div>
        <div className="pf-motif">{DOTS_MOTIF2}</div>
        <div className="pf-barrer">(1) Barrer la mention inutile.</div>
      </div>

      {/* ===== النصف الأيمن ===== */}
      <div className="pf-col pf-col-right">
        <Header />
        <Fields data={data} />

        <p className="pf-legal">
          Je Soussigné(e), autorise le Centre financier régional (CFR) à débiter mon compte
          des ordres de prélèvement établis à mon nom par{" "}
          <span className="pf-legal-name">{benef}</span> majorés par les taxes y afférentes.
        </p>
        <p className="pf-legal">
          Je déclare en outre que les réclamations éventuelles concernant les ordres de
          prélèvement présentés seront adréssés par mes soins à{" "}
          <span className="pf-legal-name">{benef}</span>
        </p>
        <p className="pf-legal">{ENGAGEMENT}</p>

        <div className="pf-cachet">CACHET DE L'APC</div>
        <p className="pf-sign-fait">
          Fait à : {lieu} Le : {date}
        </p>
        <p className="pf-sign-client">Signature du client</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// نسخة الطباعة: تُلحق بـ <body> وتبقى مخفية على الشاشة
// ------------------------------------------------------------
export function PrelevementPrintPortal({ data }: { data: PrelevementFormData }) {
  const [node, setNode] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const el = document.createElement("div");
    el.id = "pf-print-portal";
    document.body.appendChild(el);
    setNode(el);
    return () => {
      document.body.removeChild(el);
    };
  }, []);

  return node ? createPortal(<PrelevementForm data={data} />, node) : null;
}

export default PrelevementForm;