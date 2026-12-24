import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { construireBareme } from "../src/moteur/bareme";
import {
  comparerFichiers,
  decouper,
  ecrireParametres,
  lireNombre,
  lireParametres,
  type CodeMessage,
} from "../src/moteur/parametres-csv";
import { estOfficielle } from "../src/moteur/sources-officielles";

const texte = readFileSync("tests/donnees/parametres-reference.csv", "utf8");
const officiel = lireParametres(texte).fichier!;
/** Remplace une valeur (2026) dans le texte du fichier. */
const modifier = (cle: string, valeur: string) =>
  texte
    .split("\n")
    .map((l) => {
      const c = l.split(";");
      if (c[0] !== cle) return l;
      c[4] = valeur;
      return c.join(";");
    })
    .join("\n");
const codes = (t: string, gravite: "erreur" | "avertissement" = "erreur"): CodeMessage[] =>
  lireParametres(t, officiel).messages.filter((m) => m.gravite === gravite).map((m) => m.code);

describe("nombres", () => {
  test.each([
    ["58523", 58523], ["58 523", 58523], ["58\u00a0523 $", 58523], ["5,05", 5.05], ["5.05 %", 5.05],
    ["1,141,275 $", 1141275], ["1 141 275,50", 1141275.5], ["1,141.50", 1141.5], ["1.141,50", 1141.5], ["", null], ["abc", null], ["12abc", null],
  ])("lit « %s »", (brut, attendu) => expect(lireNombre(brut)).toBe(attendu));

  test("« 58,523 » est un montant dans une ligne en dollars", () => {
    const lu = lireParametres(modifier("fed.seuil.2", '"58,523"'), officiel);
    expect(lu.fichier!.lignes.find((l) => l.cle === "fed.seuil.2")!.valeurs["2026"]).toBe(58523);
  });
});

describe("lecture", () => {
  test("respecte les guillemets", () => {
    expect(decouper('a;"b;c";"d""e"\r\nf;g;h', ";")).toEqual([["a", "b;c", 'd"e'], ["f", "g", "h"]]);
  });

  test("écrire puis relire redonne le même fichier", () => {
    expect(lireParametres(ecrireParametres(officiel)).fichier).toEqual(officiel);
  });

  test("accepte un fichier à virgules et à points décimaux", () => {
    const anglais = ["cle,2026", "on.taux.1,5.5"].join("\n");
    const lu = lireParametres(anglais, officiel);
    expect(lu.messages.filter((m) => m.gravite === "erreur")).toEqual([]);
    expect(comparerFichiers(officiel, lu.fichier!)).toEqual([{ cle: "on.taux.1", annee: "2026", avant: 5.05, apres: 5.5 }]);
    expect(lu.fichier!.annees).toEqual(["2026"]);
  });

  test("une nouvelle colonne crée une année", () => {
    const lignes = texte.trimEnd().split("\n").map((l, i) => l.replace(/^((?:[^;]*;){6})/, (d) => `${d}${i === 0 ? "2028" : l.split(";")[5]};`));
    const lu = lireParametres(lignes.join("\n"), officiel);
    expect(lu.messages.filter((m) => m.gravite === "erreur")).toEqual([]);
    expect(lu.fichier!.annees).toEqual(["2026", "2027", "2028"]);
    expect(construireBareme(lu.fichier!, "2028").provinces.qc.tranches).toHaveLength(4);
  });

  test("une nouvelle année incomplète est refusée", () => {
    const lu = lireParametres("cle;2028\non.taux.1;5,05", officiel);
    expect(lu.fichier).toBeNull();
    expect(lu.messages.some((m) => m.code === "cleManquante" && m.cle === "fed.mpb")).toBe(true);
  });
});

describe("erreurs signalées", () => {
  test.each<[string, string, CodeMessage]>([
    ["fichier vide", "", "vide"],
    ["pas de colonne cle", "a;2026\nx;1", "enteteSansCle"],
    ["pas d'année", "cle;valeur\nx;1", "enteteSansAnnee"],
    ["année répétée", "cle;2026;2026\nx;1;1", "anneeRepetee"],
    ["clé répétée", texte + "fed.mpb;;;$;1;1;;\n", "cleRepetee"],
    ["nombre illisible", modifier("fed.mpb", "seize mille"), "nombreIllisible"],
    ["nombre négatif", modifier("fed.mpb", "-5"), "nombreNegatif"],
    ["taux de plus de 100 %", modifier("on.taux.1", "505"), "tauxTropGrand"],
    ["case obligatoire vide", modifier("fed.mpb", ""), "caseVide"],
    ["seuils en désordre", modifier("on.seuil.3", "50000"), "seuilsDesordonnes"],
    ["trou dans les tranches", modifier("on.taux.2", ""), "trancheIncomplete"],
  ])("%s", (_nom, t, code) => {
    expect(codes(t)).toContain(code);
    expect(lireParametres(t, officiel).fichier).toBeNull();
  });

  test.each<[string, string, CodeMessage]>([
    ["taux écrit 0,0505", modifier("on.taux.1", "0,0505"), "tauxSuspect"],
    ["clé inconnue", texte + "zz.inconnu;;;$;1;1;;\n", "cleInconnue"],
    ["crédit non publié", modifier("on.dividendesDet.credit", ""), "nonPublie"],
    ["source absente", "cle;2026\nfed.mpb;16452", "sourceAbsente"],
    ["source non officielle", "cle;2026;url\nfed.mpb;16452;https://www.exemple.com/taux", "sourceNonOfficielle"],
  ])("avertissement : %s", (_nom, t, code) => {
    expect(codes(t, "avertissement")).toContain(code);
    expect(lireParametres(t, officiel).fichier).not.toBeNull();
  });
});

test("un site officiel se reconnaît à son domaine, pas à son apparence", () => {
  expect(estOfficielle("https://www.canada.ca/fr.html")).toBe(true);
  expect(estOfficielle("https://www.canada.ca.exemple.com/")).toBe(false);
  expect(estOfficielle("https://pascanada.ca/")).toBe(false);
  expect(estOfficielle("http://www.canada.ca/")).toBe(false);
});
