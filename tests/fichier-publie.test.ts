/**
 * Contrôle du fichier publié, public/parametres.csv.
 * Ces tests tournent avant chaque mise en ligne : une erreur bloque la publication.
 */
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { construireBareme } from "../src/moteur/bareme";
import { AUCUN_REVENU, calculer, tauxMarginal } from "../src/moteur/calcul";
import { JURIDICTIONS } from "../src/moteur/juridictions";
import { lireParametres } from "../src/moteur/parametres-csv";

const { fichier, messages } = lireParametres(readFileSync("public/parametres.csv", "utf8"));
const decrire = (gravite: "erreur" | "avertissement") =>
  messages
    .filter((m) => m.gravite === gravite && m.code !== "nonPublie")
    .map((m) => `ligne ${m.ligne ?? "?"}, ${m.cle ?? ""} ${m.annee ?? ""} : ${m.code} ${m.valeur ?? ""}`);

describe("fichier publié", () => {
  test("se lit sans erreur", () => {
    expect(decrire("erreur")).toEqual([]);
    expect(fichier).not.toBeNull();
  });

  test("ne contient que des valeurs tirées de sites gouvernementaux", () => {
    expect(decrire("avertissement")).toEqual([]);
    const sansDocument = fichier!.lignes.filter((l) => l.unite !== "date" && l.source === "").map((l) => l.cle);
    expect(sansDocument).toEqual([]);
  });

  test.each(fichier?.annees ?? [])("donne un calcul plausible partout en %s", (annee) => {
    const bareme = construireBareme(fichier!, annee);
    const options = { cotisations: true, primeSante: true, reductions: true };
    for (const j of JURIDICTIONS) {
      let precedent = 0;
      for (const revenu of [0, 20_000, 50_000, 100_000, 200_000, 500_000, 2_000_000]) {
        const { impot } = calculer(j, bareme, { ...AUCUN_REVENU, emploi: revenu }, options);
        expect(impot, `${j} ${revenu}`).toBeGreaterThanOrEqual(precedent);
        expect(impot, `${j} ${revenu}`).toBeLessThanOrEqual(revenu * 0.56);
        precedent = impot;
      }
      const sommet = tauxMarginal(j, bareme, { ...AUCUN_REVENU, autres: 2_000_000 }, options, "autres")!;
      expect(sommet, j).toBeGreaterThan(0.4);
      expect(sommet, j).toBeLessThan(0.58);
    }
  });
});
