/** Barème combiné : les paliers où le taux marginal fédéral-provincial change. */
import type { Bareme } from "./bareme";
import { AUCUN_REVENU, calculer, tauxMarginal, type Options, type TypeRevenu } from "./calcul";
import type { Juridiction } from "./juridictions";

export interface Palier {
  de: number;
  /** `Infinity` pour le dernier palier. */
  a: number;
  /** Impôt combiné au début du palier. */
  impot: number;
  /** `null` : crédit pour dividendes non publié. */
  taux: Record<Exclude<TypeRevenu, "emploi" | "autres">, number | null> & { autres: number };
}

const TOLERANCE = 1e-6;

/**
 * Repère chaque changement de pente de l'impôt sur le revenu imposable ordinaire.
 *
 * Un premier balayage situe les zones où la pente change ; chaque zone est
 * ensuite résolue : entre deux droites, le point de rupture est leur
 * intersection. Si l'impôt n'y passe pas, la zone contient plusieurs ruptures
 * et on la coupe en deux.
 */
export function paliersCombines(j: Juridiction, b: Bareme, o: Options, maximum = dernierSeuil(j, b) + 10_000): Palier[] {
  const impot = (x: number) => calculer(j, b, { ...AUCUN_REVENU, autres: x }, o).impot;
  const egales = (x: number, y: number) => Math.abs(x - y) < TOLERANCE;

  const bornes = [0];
  while (bornes.at(-1)! < maximum) {
    const x = bornes.at(-1)!;
    bornes.push(x + (x < 80_000 ? 50 : x < 300_000 ? 100 : 1_000));
  }
  const y = bornes.map(impot);
  const secantes = bornes.slice(1).map((x, i) => (y[i + 1]! - y[i]!) / (x - bornes[i]!));

  const ruptures: number[] = [0];
  const ajouter = (x: number) => {
    if (x - ruptures.at(-1)! > 0.02) ruptures.push(x);
  };
  const PAS = 0.005;
  const explorer = (x0: number, x1: number, gauche: number, droite: number): void => {
    const [y0, y1] = [impot(x0), impot(x1)];
    if (egales(gauche, droite) && egales(gauche, (y1 - y0) / (x1 - x0))) return;
    if (x1 - x0 < 0.02) return ajouter((x0 + x1) / 2);
    if (!egales(gauche, droite)) {
      const x = (y1 - y0 - droite * x1 + gauche * x0) / (gauche - droite);
      if (x >= x0 && x <= x1 && Math.abs(impot(x) - (y0 + gauche * (x - x0))) < 1e-4) return ajouter(x);
    }
    const milieu = (x0 + x1) / 2;
    const [avant, ici, apres] = [impot(milieu - PAS), impot(milieu), impot(milieu + PAS)];
    explorer(x0, milieu, gauche, (ici - avant) / PAS);
    if (!egales((ici - avant) / PAS, (apres - ici) / PAS)) ajouter(milieu);
    explorer(milieu, x1, (apres - ici) / PAS, droite);
  };

  let pente = secantes[0]!;
  secantes.forEach((secante, i) => {
    const pure = egales(secante, pente) || (i + 1 < secantes.length && egales(secante, secantes[i + 1]!));
    const x0 = bornes[i]!;
    const x1 = bornes[i + 1]!;
    if (pure) {
      if (!egales(secante, pente)) ajouter(x0);
      pente = secante;
      return;
    }
    const debut = (impot(x0 + PAS) - y[i]!) / PAS;
    const fin = (y[i + 1]! - impot(x1 - PAS)) / PAS;
    if (!egales(debut, pente)) ajouter(x0);
    explorer(x0, x1, debut, fin);
    pente = fin;
  });

  return ruptures.map((de, i) => {
    const a = ruptures[i + 1] ?? Infinity;
    const milieu = a === Infinity ? de + 5_000 : (de + a) / 2;
    const r = { ...AUCUN_REVENU, autres: milieu };
    const taux = (t: TypeRevenu) => tauxMarginal(j, b, r, o, t);
    return {
      de,
      a,
      impot: impot(de),
      taux: { autres: taux("autres") ?? 0, gains: taux("gains"), divDet: taux("divDet"), divNonDet: taux("divNonDet") },
    };
  });
}

export function dernierSeuil(j: Juridiction, b: Bareme): number {
  const p = b.provinces[j];
  const finis = [
    ...b.federal.tranches.map((t) => t.seuil),
    ...p.tranches.map((t) => t.seuil),
    b.federal.montantDeBase.fin,
    p.montantDeBase.fin,
  ].filter(Number.isFinite);
  return Math.max(...finis);
}
