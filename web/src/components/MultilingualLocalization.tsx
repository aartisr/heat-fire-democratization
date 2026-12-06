import { useEffect, useState } from "react";
import "./lab-enhancements.css";

export type SupportedLanguage = "en" | "es" | "zh" | "ht" | "pt" | "vi";

interface LanguageMeta {
  code: SupportedLanguage;
  speechLocale: string;
  name: string;
  localName: string;
  targetCommunities: string;
}

export const fontLanguages: LanguageMeta[] = [
  { code: "en", speechLocale: "en-US", name: "English", localName: "English", targetCommunities: "Baseline Municipal Standard" },
  { code: "es", speechLocale: "es-US", name: "Spanish", localName: "Español", targetCommunities: "East Boston, Chelsea, Roxbury, South Bronx" },
  { code: "zh", speechLocale: "zh-HK", name: "Cantonese / Traditional", localName: "廣東話 / 中文", targetCommunities: "Chinatown Boston, Lower East Side NYC" },
  { code: "ht", speechLocale: "fr-HT", name: "Haitian Creole", localName: "Kreyòl Ayisyen", targetCommunities: "Mattapan, Hyde Park, Little Haiti" },
  { code: "pt", speechLocale: "pt-BR", name: "Portuguese", localName: "Português", targetCommunities: "Framingham, Somerville, East Boston" },
  { code: "vi", speechLocale: "vi-VN", name: "Vietnamese", localName: "Tiếng Việt", targetCommunities: "Dorchester, Fields Corner, Quincy" },
];

interface ContentTranslation {
  title: string;
  narrativeHeading: string;
  narrativeBody: string;
  thermalLegend: {
    extremeHeat: string;
    moderateHeat: string;
    coolingCorridor: string;
    canopyRefuge: string;
  };
  caseStudyTitle: string;
  caseStudyBody: string;
  safetyAction: string;
}

const TRANSLATIONS: Record<SupportedLanguage, ContentTranslation> = {
  en: {
    title: "Multilingual Frontline Community Localization",
    narrativeHeading: "Urban Heat Equity Narrative",
    narrativeBody: "Frontline neighborhoods face elevated surface temperatures and lower tree canopy due to historic disinvestment and dense asphalt. Neighborhood-scale spectral modeling highlights candidate cooling seams for community verification.",
    thermalLegend: {
      extremeHeat: "High Heat Priority Zone (Study Grid Screening)",
      moderateHeat: "Unshaded Urban Surface (Moderate Priority)",
      coolingCorridor: "Bridgeable Cooling Corridor (Cheeger Seam)",
      canopyRefuge: "Canopy & Cooling Access Anchor",
    },
    caseStudyTitle: "Local Screening & Community Audit Protocol",
    caseStudyBody: "Satellite thermal layers (70m–100m) surface where shade gaps overlap transit corridors and housing. Residents verify actual bus-stop shade, library cooling hours, and pedestrian conditions.",
    safetyAction: "Need immediate cool space? Dial 311 for public libraries and BCYF cooling centers, drink water often, and check on elders.",
  },
  es: {
    title: "Localización Multilingüe para Comunidades de Primera Línea",
    narrativeHeading: "Narrativa de Equidad Térmica Urbana",
    narrativeBody: "Los vecindarios de primera línea enfrentan mayores temperaturas superficiales debido al exceso de asfalto y menor dosel arbóreo. El análisis espectral a escala de vecindario identifica corredores prioritarios para verificación comunitaria.",
    thermalLegend: {
      extremeHeat: "Zona Prioritaria de Calor (Escala de Vecindario)",
      moderateHeat: "Superficie Urbana Sin Sombra (Prioridad Moderada)",
      coolingCorridor: "Corredor de Enfriamiento Conectable (Límite Cheeger)",
      canopyRefuge: "Refugio de Dosel y Acceso al Enfriamiento",
    },
    caseStudyTitle: "Protocolo de Revisión Comunitaria Local",
    caseStudyBody: "Las capas satelitales (70m–100m) muestran dónde faltan árboles en rutas de autobús y viviendas. Los vecinos verifican sombra real, horarios de bibliotecas con aire acondicionado y mantenimiento.",
    safetyAction: "¿Necesita aire acondicionado hoy? Llame al 311 para bibliotecas y centros BCYF, tome agua con frecuencia y visite a personas mayores.",
  },
  zh: {
    title: "前線社區多語言本地化",
    narrativeHeading: "城市熱能公平敘事",
    narrativeBody: "前線社區由於密集瀝青與較低樹冠覆蓋率而承受較高地表熱負荷。社區尺度圖譜分析可協助標記需優先實地勘查的降溫走廊。",
    thermalLegend: {
      extremeHeat: "高熱負荷優先區（社區網格篩查）",
      moderateHeat: "無遮蔭城市地表（中度優先）",
      coolingCorridor: "可連通降溫走廊（Cheeger 瓶頸）",
      canopyRefuge: "樹冠與公共避暑據點",
    },
    caseStudyTitle: "社區實地核查與規劃指南",
    caseStudyBody: "70m–100m 衛星熱力圖指出缺乏遮蔭的公交站與步行路線，由社區成員實地核實樹蔭、圖書館開放時間與飲水設施。",
    safetyAction: "今日高溫避暑：撥打 311 查詢公共圖書館與避暑中心位置，定時補水並關心長者鄰居。",
  },
  ht: {
    title: "Lokalizasyon Multileng pou Kominote yo",
    narrativeHeading: "Naratif Jistis Tèmik Urbèn",
    narrativeBody: "Kominote yo ap fè fas ak plis chalè akoz twòp asfalt ak mwens pyebwa. Modèl espektrik nan nivo katye a ede idantifye kote ki bezwen lonbraj ak verifikasyon kominotè an premye.",
    thermalLegend: {
      extremeHeat: "Zòn Priyorite Chalè (Echèl Katye)",
      moderateHeat: "Sifas san Lonbraj (Priyorite Mwayen)",
      coolingCorridor: "Koridò Refwadisman pou Konekte",
      canopyRefuge: "Zòn Pyebwa ak Sant Refwadisman",
    },
    caseStudyTitle: "Pwotokòl Verifikasyon Kominotè",
    caseStudyBody: "Done satelit 70m–100m yo montre kote lonbraj manke sou wout bis ak espas piblik. Abitan yo verifye lè sant refwadisman ak kondisyon sou teren an.",
    safetyAction: "Ou bezwen yon kote fre jodi a? Rele 311 pou jwenn bibliyotèk ak sant BCYF, bwè dlo souvan, epi tcheke granmoun aje yo.",
  },
  pt: {
    title: "Localização Multilíngue para Comunidades",
    narrativeHeading: "Narrativa de Equidade Térmica Urbana",
    narrativeBody: "Bairros vulneráveis enfrentam maior carga térmica por excesso de asfalto e menor cobertura arbórea. A análise espectral em escala de bairro aponta corredores prioritários para verificação comunitária.",
    thermalLegend: {
      extremeHeat: "Zona Prioritária de Calor (Escala de Bairro)",
      moderateHeat: "Superfície Urbana Sem Sombra",
      coolingCorridor: "Corredor Conectável de Resfriamento",
      canopyRefuge: "Refúgio de Copa Arbórea e Acesso",
    },
    caseStudyTitle: "Protocolo de Auditoria Comunitária Local",
    caseStudyBody: "Camadas de satélite de 70m–100m revelam onde faltam sombras em pontos de ônibus e calçadas; moradores validam horários de centros de resfriamento e condições locais.",
    safetyAction: "Precisa de espaço climatizado hoje? Ligue 311 para bibliotecas e centros BCYF, hidrate-se e verifique vizinhos idosos.",
  },
  vi: {
    title: "Bản địa hóa Đa ngôn ngữ cho Cộng đồng Tuyến đầu",
    narrativeHeading: "Câu chuyện Công bằng Nhiệt Đô thị",
    narrativeBody: "Các khu dân cư tuyến đầu chịu nhiệt bề mặt cao hơn do mật độ nhựa đường lớn và ít tán cây. Mô hình phổ ở cấp khu phố giúp xác định hành lang cần ưu tiên khảo sát bóng mát.",
    thermalLegend: {
      extremeHeat: "Vùng Ưu tiên Nắng nóng (Cấp Khu phố)",
      moderateHeat: "Bề mặt Đô thị Thiếu Bóng râm",
      coolingCorridor: "Hành lang Kết nối Làm mát (Cheeger)",
      canopyRefuge: "Điểm Tán cây & Trung tâm Làm mát",
    },
    caseStudyTitle: "Quy trình Khảo sát Thực địa Cộng đồng",
    caseStudyBody: "Dữ liệu vệ tinh 70m–100m chỉ ra trạm xe buýt và lối đi bộ thiếu bóng mát; người dân kiểm tra thực tế giờ mở cửa thư viện và tình trạng cây xanh.",
    safetyAction: "Cần nơi mát hôm nay? Gọi 311 để tìm thư viện và trung tâm làm mát BCYF, uống nước thường xuyên và hỏi thăm người cao tuổi.",
  },
};

export default function MultilingualLocalization() {
  const [currentLang, setCurrentLang] = useState<SupportedLanguage>("es");
  const [neighborhoodFocus, setNeighborhoodFocus] = useState("East Boston & Roxbury");
  const [speechActive, setSpeechActive] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const t = TRANSLATIONS[currentLang];
  const activeMeta = fontLanguages.find((l) => l.code === currentLang) ?? fontLanguages[0];

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleSpeech = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechNotice("Speech synthesis is not available in this browser.");
      return;
    }
    if (speechActive) {
      window.speechSynthesis.cancel();
      setSpeechActive(false);
      return;
    }
    setSpeechNotice(null);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${t.narrativeHeading}: ${neighborhoodFocus}. ${t.narrativeBody} ${t.safetyAction}`,
    );
    utterance.lang = activeMeta.speechLocale;
    utterance.onend = () => setSpeechActive(false);
    utterance.onerror = () => {
      setSpeechActive(false);
      setSpeechNotice("Audio voice unavailable for this locale on this device.");
    };
    setSpeechActive(true);
    window.speechSynthesis.speak(utterance);
  };

  const downloadFlyer = () => {
    const html = `<!doctype html>
<html lang="${currentLang}">
<head><meta charset="utf-8" /><title>${t.title} — ${neighborhoodFocus}</title>
<style>body{font-family:system-ui,sans-serif;max-width:740px;margin:32px auto;padding:24px;color:#102033;line-height:1.55;border:1px solid #cbd5e1}h1{color:#0b625b;font-size:22px}ul{padding-left:20px}.safety{padding:14px;background:#eef6f4;border:1px solid #bcdad5;margin-top:16px}</style>
</head><body>
<h1>${t.narrativeHeading} — ${neighborhoodFocus}</h1>
<p><strong>${activeMeta.localName} (${activeMeta.name})</strong></p>
<p>${t.narrativeBody}</p>
<h2>Map Legend</h2>
<ul>
<li>${t.thermalLegend.extremeHeat}</li>
<li>${t.thermalLegend.moderateHeat}</li>
<li>${t.thermalLegend.coolingCorridor}</li>
<li>${t.thermalLegend.canopyRefuge}</li>
</ul>
<p>${t.caseStudyBody}</p>
<div class="safety"><strong>Immediate Heat Safety:</strong> ${t.safetyAction}</div>
</body></html>`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `community_heat_flyer_${currentLang}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="suite-tool-card" aria-label="Multilingual frontline community localization">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 05 · Multilingual Community Accessibility</span>
          <h3>Community Heat-Equity Translator &amp; Audio Readout</h3>
          <p className="suite-tool-subtitle">
            Translate study-grid heat narratives, map legends, and immediate cooling-center guidance across six Boston community languages, test live Web Speech narration, and export a printable handout.
          </p>
        </div>
        <button type="button" onClick={downloadFlyer} className="button-link secondary">
          Download Community Flyer (.html)
        </button>
      </div>

      <div className="suite-tool-picker" role="group" aria-label="Target community language">
        {fontLanguages.map((lang) => {
          const active = currentLang === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                }
                setSpeechActive(false);
                setCurrentLang(lang.code);
              }}
              aria-pressed={active}
              className={`suite-tool-option ${active ? "is-active" : ""}`}
            >
              <span className="suite-tool-option-title">{lang.localName}</span>
              <span className="suite-tool-option-meta">{lang.name}</span>
            </button>
          );
        })}
      </div>

      <div className="suite-tool-controls">
        <label className="suite-tool-field">
          <span>Customize Neighborhood / Corridor Heading</span>
          <input
            type="text"
            value={neighborhoodFocus}
            onChange={(e) => setNeighborhoodFocus(e.target.value)}
          />
        </label>
        <div className="suite-tool-field">
          <span>Active Community Context</span>
          <div className="suite-tool-callout" style={{ margin: 0 }}>
            <span>
              <strong>{activeMeta.localName}</strong> · {activeMeta.targetCommunities}
            </span>
          </div>
        </div>
      </div>

      <div className="suite-tool-dark-feature">
        <div className="spectral-panel-head">
          <span className="eyebrow" style={{ color: "#99f6e4" }}>
            Frontline Policy &amp; Safety Narrative · {activeMeta.localName}
          </span>
          <button type="button" onClick={toggleSpeech} className="suite-tool-ghostbtn">
            {speechActive ? "Stop Audio Readout" : "Listen (Web Speech API)"}
          </button>
        </div>
        <h4>{t.narrativeHeading}: {neighborhoodFocus}</h4>
        <p>{t.narrativeBody}</p>
        <p style={{ color: "#fde68a", fontWeight: 600 }}>{t.safetyAction}</p>
        {speechNotice ? <p style={{ fontSize: 12, color: "#cbd5e1" }}>{speechNotice}</p> : null}
      </div>

      <div className="suite-tool-surface">
        <span className="eyebrow">Localized Map Legend ({activeMeta.localName})</span>
        <div className="suite-tool-legend-grid">
          <div className="suite-tool-legend-item">
            <span className="suite-tool-swatch" style={{ backgroundColor: "#dc2626" }} />
            <span>{t.thermalLegend.extremeHeat}</span>
          </div>
          <div className="suite-tool-legend-item">
            <span className="suite-tool-swatch" style={{ backgroundColor: "#d97706" }} />
            <span>{t.thermalLegend.moderateHeat}</span>
          </div>
          <div className="suite-tool-legend-item">
            <span className="suite-tool-swatch" style={{ backgroundColor: "#0284c7" }} />
            <span>{t.thermalLegend.coolingCorridor}</span>
          </div>
          <div className="suite-tool-legend-item">
            <span className="suite-tool-swatch" style={{ backgroundColor: "#059669" }} />
            <span>{t.thermalLegend.canopyRefuge}</span>
          </div>
        </div>
        <p className="spectral-panel-note">{t.caseStudyBody}</p>
      </div>
    </section>
  );
}
