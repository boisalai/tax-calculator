import { AUCUN_REVENU, type Options, type Revenus } from "../moteur/calcul";
import { estJuridiction, type Juridiction } from "../moteur/juridictions";
import type { Langue } from "./textes";

export const ONGLETS = ["comparer", "baremes", "courbes", "parametres", "methode"] as const;
export type Onglet = (typeof ONGLETS)[number];
export type Mode = "imposable" | "types";

export interface Saisie {
  annee: string;
  mode: Mode;
  /** Revenu imposable, en mode « imposable ». */
  imposable: number;
  /** Revenus réels, en mode « types ». */
  revenus: Revenus;
  cotisations: boolean;
  primeSante: boolean;
}

export const SAISIE_INITIALE: Saisie = {
  annee: "2026",
  mode: "imposable",
  imposable: 100_000,
  revenus: { ...AUCUN_REVENU, emploi: 100_000 },
  cotisations: true,
  primeSante: false,
};

export const MAXIMUM = 100_000_000;

export function revenusDe(s: Saisie): Revenus {
  return s.mode === "imposable" ? { ...AUCUN_REVENU, autres: s.imposable } : s.revenus;
}

export function optionsDe(s: Saisie): Options {
  return { cotisations: s.mode === "types" && s.cotisations, primeSante: s.primeSante, reductions: true };
}

export interface Partage {
  saisie: Partial<Saisie>;
  langue?: Langue;
  onglet?: Onglet;
  province?: Juridiction;
}

const CLES: Record<keyof Revenus, string> = { emploi: "e", autres: "x", gains: "g", divDet: "dd", divNonDet: "dn", deductions: "d" };

/**
 * Adresse à partager. Les montants vont dans le fragment (après « # »), que le
 * navigateur n'envoie à aucun serveur.
 */
export function ecrireLien(base: string, s: Saisie, langue: Langue, onglet: Onglet, province: Juridiction): string {
  const p = new URLSearchParams({ a: s.annee, l: langue, o: onglet, p: province });
  if (s.mode === "imposable") p.set("r", String(s.imposable));
  else {
    p.set("m", "types");
    for (const [cle, court] of Object.entries(CLES)) {
      const v = s.revenus[cle as keyof Revenus];
      if (v > 0) p.set(court, String(v));
    }
    if (!s.cotisations) p.set("c", "0");
  }
  if (s.primeSante) p.set("s", "1");
  return `${base.split("#")[0]}#${p}`;
}

export function lireLien(fragment: string): Partage {
  const p = new URLSearchParams(fragment.replace(/^#/, ""));
  const montant = (cle: string): number | undefined => {
    const brut = p.get(cle);
    const v = brut === null || brut === "" ? NaN : Number(brut);
    return Number.isFinite(v) && v >= 0 ? Math.min(v, MAXIMUM) : undefined;
  };
  const saisie: Partial<Saisie> = {};
  const annee = p.get("a");
  if (annee && /^\d{4}$/.test(annee)) saisie.annee = annee;
  const imposable = montant("r");
  if (imposable !== undefined) saisie.imposable = imposable;
  if (p.get("m") === "types") {
    saisie.mode = "types";
    saisie.revenus = { ...AUCUN_REVENU };
    for (const [cle, court] of Object.entries(CLES)) saisie.revenus[cle as keyof Revenus] = montant(court) ?? 0;
    saisie.cotisations = p.get("c") !== "0";
  }
  if (p.get("s") === "1") saisie.primeSante = true;
  const langue = p.get("l");
  const onglet = p.get("o");
  const province = p.get("p");
  return {
    saisie,
    ...(langue === "fr" || langue === "en" ? { langue } : {}),
    ...(ONGLETS.includes(onglet as Onglet) ? { onglet: onglet as Onglet } : {}),
    ...(province && estJuridiction(province) ? { province } : {}),
  };
}
