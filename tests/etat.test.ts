import { describe, expect, it } from "vitest";
import { ONGLETS, SAISIE_INITIALE, ecrireLien, lireLien, type Saisie } from "../src/interface/etat";

const BASE = "https://exemple.ca/impot/#ancien";

describe("lien à partager", () => {
  it("revient à la même saisie, en revenu imposable", () => {
    const s: Saisie = { ...SAISIE_INITIALE, annee: "2027", imposable: 85_250, primeSante: true };
    const lien = ecrireLien(BASE, s, "en", "comparer", "nl");
    expect(lien.split("#")).toHaveLength(2);
    const lu = lireLien(new URL(lien).hash);
    expect({ ...SAISIE_INITIALE, ...lu.saisie }).toEqual(s);
    expect(lu).toMatchObject({ langue: "en", onglet: "comparer", province: "nl" });
  });

  it("revient à la même saisie, en revenus par type", () => {
    const s: Saisie = {
      ...SAISIE_INITIALE,
      mode: "types",
      cotisations: false,
      revenus: { emploi: 60_000, autres: 0, gains: 12_000, divDet: 3_000, divNonDet: 500, deductions: 4_000 },
    };
    expect({ ...SAISIE_INITIALE, ...lireLien(new URL(ecrireLien(BASE, s, "fr", "comparer", "qc")).hash).saisie }).toEqual(s);
  });

  it("garde les montants hors de la partie envoyée au serveur", () => {
    const u = new URL(ecrireLien(BASE, SAISIE_INITIALE, "fr", ONGLETS[0], "qc"));
    expect(u.search).toBe("");
    expect(u.pathname).toBe("/impot/");
  });

  it("ignore ce qui n'est pas valide", () => {
    expect(lireLien("#a=abc&l=de&o=autre&p=xx&r=-5")).toEqual({ saisie: {} });
    expect(lireLien("")).toEqual({ saisie: {} });
    expect(lireLien("#r=1e99").saisie.imposable).toBe(100_000_000);
  });
});
