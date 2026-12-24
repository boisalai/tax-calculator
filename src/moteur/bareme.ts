/**
 * Transforme les lignes du CSV en barèmes typés pour une année.
 *
 * Les règles sont pilotées par les données : une surtaxe, une réduction pour
 * faible revenu ou un montant de base dégressif s'applique dès que ses clés
 * existent, quelle que soit la province.
 */
import { JURIDICTIONS, type Juridiction } from "./juridictions";
import type { FichierParametres } from "./parametres-csv";

export interface Tranche {
  seuil: number;
  taux: number;
}

export interface MontantDeBase {
  max: number;
  min: number;
  /** Revenu où le montant commence à diminuer, puis où il atteint son minimum. */
  debut: number;
  fin: number;
}

export interface BaremeCommun {
  tranches: Tranche[];
  montantDeBase: MontantDeBase;
  tauxCredits: number;
  /** % du dividende majoré ; `null` : non publié pour cette année. */
  creditDet: number | null;
  creditNonDet: number | null;
  /** Montant pour emploi (fédéral et Yukon) ; 0 ailleurs. */
  montantEmploi: number;
}

export interface BaremeFederal extends BaremeCommun {
  inclusionGains: number;
  majorationDet: number;
  majorationNonDet: number;
  abattementQc: number;
  /** `null` : un des paramètres de l'impôt minimum n'est pas publié. */
  imr: { taux: number; exemption: number; credits: number; deductions: number } | null;
}

export interface BaremeProvincial extends BaremeCommun {
  surtaxe: Tranche[];
  /** Réduction = montant, moins un pourcentage du revenu qui dépasse le seuil. */
  reduction: { montant: number; seuil: number; taux: number } | null;
  /** La province a une réduction pour faible revenu, mais ses montants ne sont pas publiés. */
  reductionNonPubliee: boolean;
  /** Ontario : réduction = 2 × montant − impôt. */
  reductionDouble: number;
  primeSante: { seuil: number; max: number; taux: number }[];
  deductionTravailleur: { taux: number; max: number } | null;
  /** Hors Québec : % de l'excédent de l'IMR fédéral. Au Québec : taux propre et exemption. */
  imr: { taux: number; exemption: number | null } | null;
}

export interface Cotisations {
  rpcBase: number;
  rrqBase: number;
  suppl1: number;
  suppl2: number;
  exemption: number;
  mga: number;
  mgas: number;
  ae: number;
  aeQc: number;
  aeMax: number;
  rqap: number;
  rqapMax: number;
}

export interface Bareme {
  annee: string;
  federal: BaremeFederal;
  provinces: Record<Juridiction, BaremeProvincial>;
  cotisations: Cotisations;
}

export function construireBareme(fichier: FichierParametres, annee: string): Bareme {
  const valeurs = new Map<string, number>();
  const cles = new Set(fichier.lignes.map((l) => l.cle));
  for (const l of fichier.lignes) {
    const v = l.valeurs[annee];
    if (typeof v === "number") valeurs.set(l.cle, l.unite === "%" ? v / 100 : v);
  }
  const lire = (cle: string): number => {
    const v = valeurs.get(cle);
    if (v === undefined) throw new Error(`Paramètre absent : ${cle} (${annee})`);
    return v;
  };
  const optionnel = (cle: string, defaut: number) => valeurs.get(cle) ?? defaut;
  const ouNul = (cle: string) => valeurs.get(cle) ?? null;
  const toutes = (...liste: string[]) => liste.every((c) => valeurs.has(c));
  /** Lit prefixe.1, prefixe.2… jusqu'à la première absence. */
  const serie = <T>(cle: (i: number) => string, former: (i: number) => T): T[] => {
    const liste: T[] = [];
    for (let i = 1; valeurs.has(cle(i)); i++) liste.push(former(i));
    return liste;
  };

  const commun = (j: string): BaremeCommun => {
    const max = lire(`${j}.mpb`);
    return {
      tranches: serie(
        (i) => `${j}.taux.${i}`,
        (i) => ({ taux: lire(`${j}.taux.${i}`), seuil: i === 1 ? 0 : lire(`${j}.seuil.${i}`) }),
      ),
      montantDeBase: {
        max,
        min: optionnel(`${j}.mpb.min`, max),
        debut: optionnel(`${j}.mpb.debut`, Infinity),
        fin: optionnel(`${j}.mpb.fin`, Infinity),
      },
      tauxCredits: lire(`${j}.credits.taux`),
      creditDet: ouNul(`${j}.dividendesDet.credit`),
      creditNonDet: ouNul(`${j}.dividendesNonDet.credit`),
      montantEmploi: optionnel(`${j}.emploi`, 0),
    };
  };

  const province = (j: Juridiction): BaremeProvincial => ({
    ...commun(j),
    surtaxe: serie(
      (i) => `${j}.surtaxe.seuil.${i}`,
      (i) => ({ seuil: lire(`${j}.surtaxe.seuil.${i}`), taux: lire(`${j}.surtaxe.taux.${i}`) }),
    ),
    reduction: toutes(`${j}.reduction.montant`, `${j}.reduction.seuil`, `${j}.reduction.taux`)
      ? {
          montant: lire(`${j}.reduction.montant`),
          seuil: lire(`${j}.reduction.seuil`),
          taux: lire(`${j}.reduction.taux`),
        }
      : null,
    reductionNonPubliee:
      cles.has(`${j}.reduction.montant`) &&
      !toutes(`${j}.reduction.montant`, `${j}.reduction.seuil`, `${j}.reduction.taux`),
    reductionDouble: optionnel(`${j}.reductionDouble.montant`, 0),
    primeSante: serie(
      (i) => `${j}.primeSante.seuil.${i}`,
      (i) => ({
        seuil: lire(`${j}.primeSante.seuil.${i}`),
        max: lire(`${j}.primeSante.max.${i}`),
        taux: lire(`${j}.primeSante.taux.${i}`),
      }),
    ),
    deductionTravailleur: valeurs.has(`${j}.travailleur.max`)
      ? { taux: lire(`${j}.travailleur.taux`), max: lire(`${j}.travailleur.max`) }
      : null,
    imr: toutes(`${j}.imr.taux`) && (!cles.has(`${j}.imr.exemption`) || toutes(`${j}.imr.exemption`))
      ? { taux: lire(`${j}.imr.taux`), exemption: ouNul(`${j}.imr.exemption`) }
      : null,
  });

  return {
    annee,
    federal: {
      ...commun("fed"),
      inclusionGains: lire("fed.gains.inclusion"),
      majorationDet: lire("fed.dividendesDet.majoration"),
      majorationNonDet: lire("fed.dividendesNonDet.majoration"),
      abattementQc: lire("fed.abattementQc"),
      imr: toutes("fed.imr.taux", "fed.imr.exemption", "fed.imr.credits", "fed.imr.deductions")
        ? {
            taux: lire("fed.imr.taux"),
            exemption: lire("fed.imr.exemption"),
            credits: lire("fed.imr.credits"),
            deductions: lire("fed.imr.deductions"),
          }
        : null,
    },
    provinces: Object.fromEntries(JURIDICTIONS.map((j) => [j, province(j)])) as Record<Juridiction, BaremeProvincial>,
    cotisations: {
      rpcBase: lire("cot.rpc.tauxBase"),
      rrqBase: lire("cot.rrq.tauxBase"),
      suppl1: lire("cot.pension.tauxSuppl1"),
      suppl2: lire("cot.pension.tauxSuppl2"),
      exemption: lire("cot.pension.exemption"),
      mga: lire("cot.pension.mga"),
      mgas: lire("cot.pension.mgas"),
      ae: lire("cot.ae.taux"),
      aeQc: lire("cot.ae.tauxQc"),
      aeMax: lire("cot.ae.max"),
      rqap: lire("cot.rqap.taux"),
      rqapMax: lire("cot.rqap.max"),
    },
  };
}
