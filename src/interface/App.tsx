import { useCallback, useEffect, useMemo, useState } from "react";
import { construireBareme } from "../moteur/bareme";
import type { Juridiction } from "../moteur/juridictions";
import { dateMiseAJour, lireParametres, type FichierParametres, type Lecture } from "../moteur/parametres-csv";
import { Baremes } from "./Baremes";
import { Comparer } from "./Comparer";
import { Courbes } from "./Courbes";
import { ONGLETS, SAISIE_INITIALE, lireLien, type Onglet, type Saisie } from "./etat";
import { date } from "./format";
import { Methode } from "./Methode";
import { Parametres } from "./Parametres";
import { TEXTES, type Langue } from "./textes";

const CLE_FICHIER = "impot-canada.parametres";
const CLE_LANGUE = "impot-canada.langue";
const CLE_THEME = "impot-canada.theme";

/** Le stockage peut être bloqué (navigation privée) : l'application marche quand même. */
const memoire = {
  lire: (cle: string): string | null => {
    try {
      return localStorage.getItem(cle);
    } catch {
      return null;
    }
  },
  ecrire: (cle: string, valeur: string | null) => {
    try {
      if (valeur === null) localStorage.removeItem(cle);
      else localStorage.setItem(cle, valeur);
    } catch {
      /* rien à faire */
    }
  },
};

interface FichierPerso {
  nom: string;
  texte: string;
}

function lirePerso(): FichierPerso | null {
  try {
    const x: unknown = JSON.parse(memoire.lire(CLE_FICHIER) ?? "null");
    return x && typeof x === "object" && "nom" in x && "texte" in x ? { nom: String(x.nom), texte: String(x.texte) } : null;
  } catch {
    return null;
  }
}

const partage = lireLien(location.hash);

function langueInitiale(): Langue {
  const gardee = memoire.lire(CLE_LANGUE);
  return partage.langue ?? (gardee === "en" || gardee === "fr" ? gardee : "fr");
}

export function App() {
  const [langue, setLangue] = useState<Langue>(langueInitiale);
  const [sombre, setSombre] = useState(() => {
    const garde = memoire.lire(CLE_THEME);
    return garde ? garde === "sombre" : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  const [onglet, setOnglet] = useState<Onglet>(partage.onglet ?? "comparer");
  const [province, setProvince] = useState<Juridiction>(partage.province ?? "qc");
  const [saisie, setSaisie] = useState<Saisie>({ ...SAISIE_INITIALE, ...partage.saisie });
  const [officiel, setOfficiel] = useState<{ texte: string; lecture: Lecture } | "echec" | null>(null);
  const [perso, setPerso] = useState<FichierPerso | null>(lirePerso);
  const t = TEXTES[langue];

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}parametres.csv`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((texte) => setOfficiel({ texte, lecture: lireParametres(texte) }))
      .catch(() => setOfficiel("echec"));
  }, []);

  useEffect(() => {
    document.documentElement.lang = langue === "fr" ? "fr-CA" : "en-CA";
    document.title = t.titrePage;
    memoire.ecrire(CLE_LANGUE, langue);
  }, [langue, t]);

  useEffect(() => {
    document.documentElement.dataset.theme = sombre ? "sombre" : "clair";
  }, [sombre]);

  const base = officiel && officiel !== "echec" ? officiel.lecture.fichier : null;
  const lecturePerso = useMemo(() => (perso && base ? lireParametres(perso.texte, base) : null), [perso, base]);
  const actif: FichierParametres | null = lecturePerso?.fichier ?? base;
  const annee = actif ? (actif.annees.includes(saisie.annee) ? saisie.annee : actif.annees[0]!) : saisie.annee;
  const bareme = useMemo(() => (actif ? construireBareme(actif, annee) : null), [actif, annee]);

  const charger = useCallback(
    (fichier: FichierPerso): Lecture => {
      const lecture = lireParametres(fichier.texte, base ?? undefined);
      if (lecture.fichier) {
        setPerso(fichier);
        memoire.ecrire(CLE_FICHIER, JSON.stringify(fichier));
      }
      return lecture;
    },
    [base],
  );
  const revenir = () => {
    setPerso(null);
    memoire.ecrire(CLE_FICHIER, null);
  };
  const modifier = useCallback((m: Partial<Saisie>) => setSaisie((s) => ({ ...s, ...m })), []);

  const voirBareme = (j: Juridiction) => {
    setProvince(j);
    setOnglet("baremes");
    window.scrollTo({ top: 0 });
  };

  if (!officiel) return <p className="etat-page">{t.chargement}</p>;
  if (!base || !actif || !bareme || officiel === "echec") {
    return <p className="etat-page" role="alert">{officiel === "echec" ? t.echecChargement : t.fichierInvalide}</p>;
  }

  const s = { ...saisie, annee };
  const communs = { t, langue, bareme, saisie: s, modifier };
  const maj = dateMiseAJour(actif, annee);

  return (
    <div className="page">
      <header className="entete">
        <div className="entete-outils">
          <button type="button" lang={langue === "fr" ? "en" : "fr"} onClick={() => setLangue(langue === "fr" ? "en" : "fr")}>
            {t.autreLangue}
          </button>
          <button
            type="button"
            onClick={() => {
              setSombre(!sombre);
              memoire.ecrire(CLE_THEME, sombre ? "clair" : "sombre");
            }}
          >
            {sombre ? t.theme.clair : t.theme.sombre}
          </button>
        </div>
        <h1>{t.titre}</h1>
        <p>{t.sousTitre}</p>
      </header>

      <nav className="onglets" aria-label={t.titrePage}>
        {ONGLETS.map((o) => (
          <button key={o} type="button" aria-current={o === onglet ? "page" : undefined} onClick={() => setOnglet(o)}>
            {t.onglets[o]}
          </button>
        ))}
      </nav>

      {perso && lecturePerso?.fichier && (
        <p className="banniere" role="status">
          {t.banniere}{" "}
          <button type="button" className="lien" onClick={revenir}>
            {t.parametres.revenir}
          </button>
        </p>
      )}

      <main>
        {onglet === "comparer" && (
          <Comparer {...communs} annees={actif.annees} fichier={actif} province={province} voirBareme={voirBareme} />
        )}
        {onglet === "baremes" && <Baremes {...communs} annees={actif.annees} province={province} setProvince={setProvince} />}
        {onglet === "courbes" && <Courbes {...communs} annees={actif.annees} />}
        {onglet === "parametres" && (
          <Parametres
            t={t}
            langue={langue}
            officiel={base}
            texteOfficiel={officiel.texte}
            actif={actif}
            perso={lecturePerso?.fichier ? perso : null}
            charger={charger}
            revenir={revenir}
          />
        )}
        {onglet === "methode" && <Methode langue={langue} fichier={actif} />}
      </main>

      <footer className="pied">
        <p>{t.pied.avis}</p>
        <p>
          {maj && `${t.pied.maj(date(maj, langue))} `}
          {t.pied.claude} {t.pied.drapeaux}
        </p>
      </footer>
    </div>
  );
}
