/**
 * Contrôle externe. Ces chiffres ne servent JAMAIS de source au calculateur :
 * les paramètres viennent des gouvernements. On vérifie seulement que le
 * résultat final concorde avec celui d'un tiers indépendant.
 *
 * Taux marginaux maximums combinés de 2026, KPMG, Tax Facts 2026-2027 :
 * [revenu ordinaire, gains, dividendes déterminés, dividendes non déterminés].
 */
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { construireBareme } from "../src/moteur/bareme";
import { AUCUN_REVENU, OPTIONS_USUELLES, tauxMarginal } from "../src/moteur/calcul";
import { JURIDICTIONS, type Juridiction } from "../src/moteur/juridictions";
import { lireParametres } from "../src/moteur/parametres-csv";

const KPMG: Record<Juridiction, [number, number, number, number]> = {
  bc: [53.5, 26.75, 36.54, 48.89], ab: [48, 24, 34.31, 42.3], sk: [47.5, 23.75, 29.64, 41.34], mb: [50.4, 25.2, 37.79, 46.67],
  on: [53.53, 26.76, 39.34, 47.74], qc: [53.31, 26.65, 40.11, 48.7], nb: [52.5, 26.25, 32.4, 46.83], ns: [54, 27, 41.58, 49.99],
  pe: [53, 26.5, 37.92, 49.07], nl: [54.8, 27.4, 46.2, 48.96], yt: [48, 24, 28.92, 44.05], nt: [47.05, 23.53, 28.33, 36.82], nu: [44.5, 22.25, 33.08, 37.79],
};
const { fichier } = lireParametres(readFileSync("tests/donnees/parametres-reference.csv", "utf8"));
const bareme = construireBareme(fichier!, "2026");

test.each(JURIDICTIONS)("%s : taux maximums à 0,01 point près", (j) => {
  const r = { ...AUCUN_REVENU, autres: 2_000_000 };
  (["autres", "gains", "divDet", "divNonDet"] as const).forEach((type, i) => {
    const ecart = Math.abs(100 * tauxMarginal(j, bareme, r, OPTIONS_USUELLES, type)! - KPMG[j][i]!);
    expect(ecart, type).toBeLessThan(0.0101);
  });
});
