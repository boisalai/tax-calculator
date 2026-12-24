/**
 * Lecture, contrôle et écriture du fichier des paramètres.
 *
 * Format : une ligne par valeur, une colonne par année.
 *   cle;libelle;label;unite;2026;2027;source;url
 *
 * Toute colonne dont le titre est une année (2026, 2027, 2028…) devient une
 * année du calculateur. Le séparateur peut être « ; », « , » ou une tabulation,
 * et la décimale une virgule ou un point : le fichier passe donc par Excel ou
 * LibreOffice, en français comme en anglais, sans réglage particulier.
 *
 * Une case vide veut dire « non publié » : aucune source officielle ne donne
 * encore la valeur. Le calculateur n'applique alors pas la règle et le signale.
 */

import { estOfficielle } from "./sources-officielles";

export type Unite = "$" | "%" | "date";

export interface LigneParametre {
  cle: string;
  libelle: string;
  label: string;
  unite: Unite;
  /** Valeur par année ; `null` : tranche inexistante, ou valeur non publiée. */
  valeurs: Record<string, number | string | null>;
  /** Document officiel d'où vient la valeur, puis son ou ses adresses. */
  source: string;
  urls: string[];
}

export interface FichierParametres {
  annees: string[];
  lignes: LigneParametre[];
}

export type CodeMessage =
  | "vide"
  | "enteteSansCle"
  | "enteteSansAnnee"
  | "anneeRepetee"
  | "cleRepetee"
  | "cleInconnue"
  | "nombreIllisible"
  | "nombreNegatif"
  | "tauxTropGrand"
  | "tauxSuspect"
  | "caseVide"
  | "nonPublie"
  | "sourceAbsente"
  | "sourceNonOfficielle"
  | "cleManquante"
  | "valeurOfficielleReprise"
  | "seuilsDesordonnes"
  | "trancheIncomplete"
  | "miseAJourIllisible";

export interface Message {
  gravite: "erreur" | "avertissement";
  code: CodeMessage;
  /** Numéro de ligne dans le fichier (1 = titres). */
  ligne?: number;
  cle?: string;
  annee?: string;
  valeur?: string;
}

export interface Lecture {
  fichier: FichierParametres | null;
  messages: Message[];
}

const CLE_DATE = "miseAJour";
/** Clés dont la case peut rester vide : la tranche n'existe pas cette année-là. */
const TRANCHE = /^([a-z]{2,3})\.(taux|seuil)\.(\d+)$/;
/** Règles que le calculateur peut laisser de côté quand la valeur n'est pas publiée. */
const REPORTABLE = /^([a-z]{2}\.(dividendesDet|dividendesNonDet|reduction|imr)|fed\.imr)\./;

/** Découpe un texte CSV en cellules (guillemets doubles selon RFC 4180). */
export function decouper(texte: string, separateur: string): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = "";
  let entreGuillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i]!;
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') {
        cellule += '"';
        i++;
      } else if (c === '"') entreGuillemets = false;
      else cellule += c;
    } else if (c === '"' && cellule === "") entreGuillemets = true;
    else if (c === separateur) {
      ligne.push(cellule);
      cellule = "";
    } else if (c === "\n") {
      ligne.push(cellule);
      lignes.push(ligne);
      ligne = [];
      cellule = "";
    } else if (c !== "\r") cellule += c;
  }
  if (cellule !== "" || ligne.length > 0) {
    ligne.push(cellule);
    lignes.push(ligne);
  }
  return lignes;
}

function trouverSeparateur(premiereLigne: string): string {
  const candidats = [";", "\t", ","];
  const compte = (s: string) => premiereLigne.split(s).length;
  return candidats.reduce((meilleur, s) => (compte(s) > compte(meilleur) ? s : meilleur));
}

/** Lit « 58 523 », « 58523 », « 5,05 », « 5.05 % » ou « 1,141,275 $ ». Renvoie `null` si illisible. */
export function lireNombre(brut: string): number | null {
  let t = brut.replace(/[\s\u00a0\u202f$%]/g, "").replace(/\u2212/g, "-");
  if (t === "") return null;
  const virgules = (t.match(/,/g) ?? []).length;
  if (virgules > 0 && t.includes(".")) {
    // Les deux signes sont présents : le dernier est la décimale.
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (virgules > 1) t = t.replace(/,/g, "");
  else if (virgules === 1) t = t.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/**
 * Une virgule seule suivie de trois chiffres (« 58,523 ») est ambiguë. Pour un
 * montant en dollars, c'est un séparateur de milliers ; pour un taux, une décimale.
 */
function lireValeur(brut: string, unite: Unite): number | null {
  if (unite === "$" && /^\s*\$?\s*\d{1,3},\d{3}\s*\$?\s*$/.test(brut)) return lireNombre(brut.replace(",", ""));
  return lireNombre(brut);
}

/**
 * Lit un fichier de paramètres.
 *
 * @param officiel  Fichier publié avec le site. S'il est fourni, il sert de
 *   référence : les clés qui manquent sont reprises de lui pour ses années, et
 *   une clé qu'il ne connaît pas est signalée.
 */
export function lireParametres(texteBrut: string, officiel?: FichierParametres): Lecture {
  const messages: Message[] = [];
  const erreur = (code: CodeMessage, details: Omit<Message, "gravite" | "code"> = {}) =>
    messages.push({ gravite: "erreur", code, ...details });
  const avertir = (code: CodeMessage, details: Omit<Message, "gravite" | "code"> = {}) =>
    messages.push({ gravite: "avertissement", code, ...details });

  const texte = texteBrut.replace(/^\ufeff/, "");
  const premiere = texte.split(/\r?\n/, 1)[0] ?? "";
  if (texte.trim() === "") {
    erreur("vide");
    return { fichier: null, messages };
  }
  const table = decouper(texte, trouverSeparateur(premiere));
  const titres = (table[0] ?? []).map((t) => t.trim());
  const colonne = (nom: string) => titres.findIndex((t) => t.toLowerCase() === nom);
  const iCle = colonne("cle") >= 0 ? colonne("cle") : colonne("clé");
  if (iCle < 0) erreur("enteteSansCle", { ligne: 1 });
  const annees = titres.flatMap((t, i) => (/^(19|20|21)\d{2}$/.test(t) ? [{ annee: t, i }] : []));
  if (annees.length === 0) erreur("enteteSansAnnee", { ligne: 1 });
  const vues = new Set<string>();
  for (const { annee } of annees) {
    if (vues.has(annee)) erreur("anneeRepetee", { ligne: 1, annee });
    vues.add(annee);
  }
  if (messages.length > 0) return { fichier: null, messages };

  const connues = new Map(officiel?.lignes.map((l) => [l.cle, l]));
  const lues = new Map<string, LigneParametre>();
  const numeroDeLigne = new Map<string, number>();

  table.slice(1).forEach((cellules, index) => {
    const ligne = index + 2;
    const cle = (cellules[iCle] ?? "").trim();
    if (cle === "") return;
    if (lues.has(cle)) return void erreur("cleRepetee", { ligne, cle });
    const reference = connues.get(cle);
    if (officiel && !reference && !TRANCHE.test(cle)) avertir("cleInconnue", { ligne, cle });
    const cellule = (nom: string) => {
      const i = colonne(nom);
      return i >= 0 ? (cellules[i] ?? "").trim() : "";
    };
    const uniteBrute = cellule("unite") || reference?.unite || "";
    const unite: Unite = cle === CLE_DATE ? "date" : uniteBrute.includes("%") ? "%" : "$";

    const valeurs: LigneParametre["valeurs"] = {};
    for (const { annee, i } of annees) {
      const brut = (cellules[i] ?? "").trim();
      if (brut === "") {
        valeurs[annee] = null;
        if (REPORTABLE.test(cle)) avertir("nonPublie", { ligne, cle, annee });
        else if (cle !== CLE_DATE && !TRANCHE.test(cle)) erreur("caseVide", { ligne, cle, annee });
        continue;
      }
      if (cle === CLE_DATE) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(brut)) avertir("miseAJourIllisible", { ligne, cle, annee, valeur: brut });
        valeurs[annee] = brut;
        continue;
      }
      const nombre = lireValeur(brut, unite);
      if (nombre === null) {
        erreur("nombreIllisible", { ligne, cle, annee, valeur: brut });
        continue;
      }
      if (nombre < 0) erreur("nombreNegatif", { ligne, cle, annee, valeur: brut });
      if (unite === "%" && nombre > 100) erreur("tauxTropGrand", { ligne, cle, annee, valeur: brut });
      // 0,0505 au lieu de 5,05 : l'erreur la plus probable dans une colonne de taux.
      if (unite === "%" && nombre > 0 && nombre < 0.3) avertir("tauxSuspect", { ligne, cle, annee, valeur: brut });
      valeurs[annee] = nombre;
    }
    const urls = cellule("url").split(/\s+/).filter(Boolean);
    const publiee = Object.values(valeurs).some((v) => typeof v === "number");
    if (publiee && urls.length === 0) avertir("sourceAbsente", { ligne, cle });
    for (const u of urls) if (!estOfficielle(u)) avertir("sourceNonOfficielle", { ligne, cle, valeur: u });
    lues.set(cle, {
      cle,
      libelle: cellule("libelle") || reference?.libelle || cle,
      label: cellule("label") || reference?.label || cle,
      unite,
      valeurs,
      source: cellule("source"),
      urls: urls.filter((u) => /^https?:\/\//.test(u)),
    });
    numeroDeLigne.set(cle, ligne);
  });

  const listeAnnees = annees.map((a) => a.annee).sort();

  // Clés absentes : reprises du fichier officiel quand il couvre l'année.
  for (const reference of officiel?.lignes ?? []) {
    if (lues.has(reference.cle)) continue;
    const valeurs: LigneParametre["valeurs"] = {};
    for (const annee of listeAnnees) {
      const valeur = reference.valeurs[annee];
      valeurs[annee] = valeur ?? null;
      if (reference.cle === CLE_DATE || valeur != null || TRANCHE.test(reference.cle)) continue;
      if (REPORTABLE.test(reference.cle)) {
        avertir("nonPublie", { cle: reference.cle, annee });
        continue;
      }
      erreur("cleManquante", { cle: reference.cle, annee });
    }
    if (reference.cle !== CLE_DATE) avertir("valeurOfficielleReprise", { cle: reference.cle });
    lues.set(reference.cle, { ...reference, valeurs });
  }

  verifierTranches(lues, listeAnnees, numeroDeLigne, erreur);

  const enErreur = messages.some((m) => m.gravite === "erreur");
  // Ordre du fichier officiel d'abord : l'écran et l'export restent stables.
  const ordre = new Map(officiel?.lignes.map((l, i) => [l.cle, i]));
  const lignes = [...lues.values()].sort((a, b) => (ordre.get(a.cle) ?? 1e6) - (ordre.get(b.cle) ?? 1e6));
  return { fichier: enErreur ? null : { annees: listeAnnees, lignes }, messages };
}

/** Une table d'impôt se lit d'un trait : tranches 1, 2, 3… sans trou, seuils croissants. */
function verifierTranches(
  lignes: Map<string, LigneParametre>,
  annees: string[],
  numeros: Map<string, number>,
  erreur: (code: CodeMessage, details: Omit<Message, "gravite" | "code">) => void,
): void {
  const maximum = new Map<string, number>();
  for (const cle of lignes.keys()) {
    const m = TRANCHE.exec(cle);
    if (m) maximum.set(m[1]!, Math.max(maximum.get(m[1]!) ?? 0, Number(m[3])));
  }
  for (const [prefixe, n] of maximum) {
    for (const annee of annees) {
      let precedent = 0;
      let terminee = false;
      for (let i = 1; i <= n; i++) {
        const cleTaux = `${prefixe}.taux.${i}`;
        const cleSeuil = `${prefixe}.seuil.${i}`;
        const taux = lignes.get(cleTaux)?.valeurs[annee] ?? null;
        const seuil = i === 1 ? 0 : (lignes.get(cleSeuil)?.valeurs[annee] ?? null);
        if (taux === null && (seuil === null || i === 1)) {
          if (i === 1) erreur("trancheIncomplete", { cle: cleTaux, annee, ligne: numeros.get(cleTaux) });
          terminee = true;
          continue;
        }
        if (taux === null || seuil === null || terminee) {
          const cle = taux === null ? cleTaux : cleSeuil;
          erreur("trancheIncomplete", { cle, annee, ligne: numeros.get(cle) });
          continue;
        }
        if (i > 1 && Number(seuil) <= precedent) {
          erreur("seuilsDesordonnes", { cle: cleSeuil, annee, ligne: numeros.get(cleSeuil), valeur: String(seuil) });
        }
        precedent = Number(seuil);
      }
    }
  }
}

function proteger(cellule: string): string {
  return /[";\n\r]/.test(cellule) ? `"${cellule.replace(/"/g, '""')}"` : cellule;
}

/** Écrit le fichier dans le format du dépôt (« ; », décimale à virgule, UTF-8 avec BOM pour Excel). */
export function ecrireParametres(fichier: FichierParametres): string {
  const titres = ["cle", "libelle", "label", "unite", ...fichier.annees, "source", "url"];
  const lignes = fichier.lignes.map((l) => [
    l.cle,
    l.libelle,
    l.label,
    l.unite,
    ...fichier.annees.map((a) => {
      const v = l.valeurs[a];
      return v == null ? "" : typeof v === "number" ? String(v).replace(".", ",") : v;
    }),
    l.source,
    l.urls.join(" "),
  ]);
  return "\ufeff" + [titres, ...lignes].map((l) => l.map(proteger).join(";")).join("\n") + "\n";
}

export interface Difference {
  cle: string;
  annee: string;
  avant: number | string | null;
  apres: number | string | null;
}

/** Valeurs qui diffèrent entre deux fichiers, pour les années qu'ils ont en commun. */
export function comparerFichiers(avant: FichierParametres, apres: FichierParametres): Difference[] {
  const reference = new Map(avant.lignes.map((l) => [l.cle, l]));
  const communes = apres.annees.filter((a) => avant.annees.includes(a));
  return apres.lignes.flatMap((l) =>
    communes.flatMap((annee) => {
      const a = reference.get(l.cle)?.valeurs[annee] ?? null;
      const b = l.valeurs[annee] ?? null;
      return a === b || l.cle === CLE_DATE ? [] : [{ cle: l.cle, annee, avant: a, apres: b }];
    }),
  );
}

export function dateMiseAJour(fichier: FichierParametres, annee: string): string | null {
  const v = fichier.lignes.find((l) => l.cle === CLE_DATE)?.valeurs[annee];
  return typeof v === "string" ? v : null;
}
