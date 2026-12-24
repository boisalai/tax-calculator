/** Règles de calcul, vérifiées sur une copie figée des paramètres du 23 décembre 2026. */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { construireBareme } from "../src/moteur/bareme";
import {
  AUCUN_REVENU, OPTIONS_USUELLES, calculer, impotAdditionnel, impotParTranches, montantDeBase, tauxMarginal, type Revenus,
} from "../src/moteur/calcul";
import { JURIDICTIONS, type Juridiction } from "../src/moteur/juridictions";
import { paliersCombines } from "../src/moteur/paliers";
import { lireParametres } from "../src/moteur/parametres-csv";

const { fichier } = lireParametres(readFileSync("tests/donnees/parametres-reference.csv", "utf8"));
const b26 = construireBareme(fichier!, "2026");
const b27 = construireBareme(fichier!, "2027");
const revenu = (r: Partial<Revenus>): Revenus => ({ ...AUCUN_REVENU, ...r });
const salarie = { cotisations: true, primeSante: false, reductions: true };

describe("barèmes de l'ARC", () => {
  // Constantes K et KP publiées dans le T4127 : taux × revenu − K doit égaler l'impôt par tranches.
  const constantes = JSON.parse(readFileSync("tests/donnees/constantes-arc.json", "utf8")) as Record<string, Record<string, number[]>>;
  test.each(["2026", "2027"])("les constantes publiées pour %s sont retrouvées", (annee) => {
    const b = annee === "2026" ? b26 : b27;
    for (const [j, liste] of Object.entries(constantes[annee]!)) {
      const { tranches } = j === "fed" ? b.federal : b.provinces[j as Juridiction];
      expect(tranches, j).toHaveLength(liste.length);
      tranches.forEach((t, i) => {
        const x = (tranches[i + 1]?.seuil ?? t.seuil + 100_000) - 1;
        expect(Math.abs(t.taux * x - impotParTranches(x, tranches) - liste[i]!), `${j} ${i + 1}`).toBeLessThan(0.51);
      });
    }
  });
});

describe("exemples calculés à la main, 2026", () => {
  test("Québec, 100 000 $ d'autres revenus", () => {
    const x = calculer("qc", b26, revenu({ autres: 100_000 }));
    const fed = (58_523 * 0.14 + 41_477 * 0.205 - 16_452 * 0.14) * (1 - 0.165);
    const qc = 54_345 * 0.14 + 45_655 * 0.19 - 18_952 * 0.14;
    expect(x.federal.impot).toBeCloseTo(fed, 6);
    expect(x.provincial.impot).toBeCloseTo(qc, 6);
    expect(x.impot).toBeCloseTo(25_647.395, 3);
  });

  test("Québec, salaire de 100 000 $ avec cotisations", () => {
    const x = calculer("qc", b26, revenu({ emploi: 100_000 }), salarie);
    expect(x.cotisations).toMatchObject({ pensionBase: expect.closeTo(3_768.3, 6), pensionSuppl: expect.closeTo(1_127, 6), ae: expect.closeTo(895.7, 6), rqap: expect.closeTo(430, 6) });
    expect(x.federal.revenuImposable).toBeCloseTo(98_873, 6);
    expect(x.provincial.revenuImposable).toBeCloseTo(97_423, 6);
    expect(x.impot).toBeCloseTo(11_054.05565 + 13_139.84, 4);
  });

  test("Ontario : la surtaxe se calcule avant le crédit pour dividendes", () => {
    const x = calculer("on", b26, revenu({ autres: 100_000, divDet: 10_000 }));
    const imposable = 113_800;
    const base = 53_891 * 0.0505 + (107_785 - 53_891) * 0.0915 + (imposable - 107_785) * 0.1116 - b26.provinces.on.montantDeBase.max * 0.0505;
    const surtaxe = Math.max(0, base - 5_818) * 0.2 + Math.max(0, base - 7_446) * 0.36;
    expect(surtaxe).toBeGreaterThan(0);
    expect(x.provincial.impot).toBeCloseTo(base + surtaxe - 13_800 * 0.1, 6);
  });

  test("contribution-santé de l'Ontario", () => {
    const prime = (r: number) => calculer("on", b26, revenu({ autres: r }), { ...OPTIONS_USUELLES, primeSante: true }).provincial.primeSante;
    expect([20_000, 21_000, 30_000, 37_000, 40_000, 48_300, 60_000, 72_400, 100_000, 200_400, 300_000].map(prime).map(Math.round))
      .toEqual([0, 60, 300, 360, 450, 525, 600, 700, 750, 850, 900]);
  });

  test("Colombie-Britannique : la réduction s'éteint à 44 952 $", () => {
    const reduction = (r: number) => calculer("bc", b26, revenu({ autres: r })).provincial.reduction;
    expect(reduction(25_570)).toBeCloseTo(690, 6);
    expect(reduction(35_570)).toBeCloseTo(690 - 356, 6);
    expect(reduction(44_952)).toBeCloseTo(0, 1);
    expect(reduction(60_000)).toBe(0);
  });
});

test("le montant de base fédéral diminue entre deux seuils", () => {
  const m = b26.federal.montantDeBase;
  expect(montantDeBase(181_440, m)).toBe(16_452);
  expect(montantDeBase((181_440 + 258_482) / 2, m)).toBeCloseTo((16_452 + 14_829) / 2, 6);
  expect(montantDeBase(300_000, m)).toBe(14_829);
});

describe("propriétés générales", () => {
  test.each(JURIDICTIONS)("%s : jamais d'impôt négatif, et l'impôt monte avec le revenu ordinaire", (j) => {
    for (const b of [b26, b27]) {
      let precedent = 0;
      for (let r = 0; r <= 400_000; r += 2_500) {
        const { impot } = calculer(j, b, revenu({ autres: r }));
        expect(impot).toBeGreaterThanOrEqual(precedent);
        precedent = impot;
      }
      expect(calculer(j, b, revenu({ divDet: 40_000, deductions: 90_000 })).impot).toBe(0);
    }
  });

  test.each(JURIDICTIONS)("%s : les paliers combinés redonnent l'impôt exact", (j) => {
    const paliers = paliersCombines(j, b26, OPTIONS_USUELLES);
    for (const p of paliers.slice(0, -1)) {
      const milieu = (p.de + p.a) / 2;
      expect(p.impot + (milieu - p.de) * p.taux.autres).toBeCloseTo(calculer(j, b26, revenu({ autres: milieu })).impot, 1);
    }
  });

  test("un gain en capital coûte la moitié d'un revenu ordinaire", () => {
    const r = revenu({ autres: 120_000 });
    for (const j of JURIDICTIONS) {
      expect(impotAdditionnel(j, b26, r, OPTIONS_USUELLES, "gains", 1_000)).toBeCloseTo(impotAdditionnel(j, b26, r, OPTIONS_USUELLES, "autres", 500), 6);
    }
  });
});

describe("valeurs non publiées", () => {
  test("sans crédit publié, un dividende rend le résultat incomplet et le taux inconnu", () => {
    const r = revenu({ autres: 50_000, divDet: 10_000 });
    const x = calculer("ab", b27, r);
    expect(x).toMatchObject({ complet: false, nonPublie: ["creditDet", "imrProvincial"] });
    expect(tauxMarginal("ab", b27, r, OPTIONS_USUELLES, "divDet")).toBeNull();
    // Le crédit inconnu peut effacer l'impôt sur les autres revenus : leur taux est inconnu aussi.
    expect(tauxMarginal("ab", b27, r, OPTIONS_USUELLES, "gains")).toBeNull();
    expect(tauxMarginal("ab", b27, revenu({ autres: 50_000 }), OPTIONS_USUELLES, "gains")).not.toBeNull();
    expect(calculer("ab", b26, r).complet).toBe(true);
    expect(calculer("ab", b27, revenu({ autres: 50_000 })).complet).toBe(true);
  });

  test("la réduction du Nouveau-Brunswick n'est pas appliquée, et c'est signalé", () => {
    const x = calculer("nb", b26, revenu({ autres: 22_000 }));
    expect(x.provincial.reduction).toBe(0);
    expect(x.nonPublie).toContain("reduction");
  });
});

describe("impôt minimum", () => {
  test("ne s'applique pas à un salaire", () => {
    for (const j of JURIDICTIONS) expect(calculer(j, b26, revenu({ emploi: 400_000 }), salarie).imr!.total, j).toBe(0);
  });

  test("Saskatchewan, 500 000 $ de gains en capital", () => {
    const x = calculer("sk", b26, revenu({ gains: 500_000 }));
    const minimum = (500_000 - 181_440) * 0.205 - 0.5 * x.federal.creditBase;
    expect(x.imr!.montantMinimum).toBeCloseTo(minimum, 6);
    expect(x.imr!.federal).toBeCloseTo(minimum - x.federal.impot, 6);
    expect(x.imr!.provincial).toBeCloseTo(0.5 * (minimum - x.federal.impot), 6);
  });

  test("Québec : calcul distinct à 19 % au-dessus de 183 680 $", () => {
    const x = calculer("qc", b26, revenu({ gains: 1_000_000 }));
    const minimum = (1_000_000 - 183_680) * 0.19 - 0.5 * 18_952 * 0.14;
    expect(x.imr!.provincial).toBeCloseTo(Math.max(0, minimum - x.provincial.impot), 6);
  });
});
