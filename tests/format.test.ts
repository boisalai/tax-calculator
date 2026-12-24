import { describe, expect, it } from "vitest";
import { dollars, pourcent } from "../src/interface/format";

describe("affichage des nombres", () => {
  const texte = (s: string) => s.replace(/\s/g, " ");

  it("arrondit la demie vers le haut, malgré la virgule flottante", () => {
    for (const x of [0.53305, 0.53305 - 1e-9, 0.53305 + 1e-9]) expect(texte(pourcent(x, "fr"))).toBe("53,31 %");
    expect(texte(pourcent(0.5304, "fr"))).toBe("53,04 %");
    expect(texte(dollars(0.5, "fr"))).toBe("1 $");
  });

  it("n'affiche jamais « -0 »", () => {
    expect(texte(pourcent(-1e-9, "fr"))).toBe("0,00 %");
    expect(texte(dollars(-0.001, "fr", 2))).toBe("0,00 $");
    expect(dollars(-0.4, "en")).toBe("$0");
  });
});
