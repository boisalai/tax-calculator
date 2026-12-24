/** Les 13 provinces et territoires, dans l'ordre d'ouest en est puis les territoires. */
export const JURIDICTIONS = ["bc", "ab", "sk", "mb", "on", "qc", "nb", "ns", "pe", "nl", "yt", "nt", "nu"] as const;

export type Juridiction = (typeof JURIDICTIONS)[number];

export const NOMS: Record<Juridiction, { fr: string; en: string }> = {
  bc: { fr: "Colombie-Britannique", en: "British Columbia" },
  ab: { fr: "Alberta", en: "Alberta" },
  sk: { fr: "Saskatchewan", en: "Saskatchewan" },
  mb: { fr: "Manitoba", en: "Manitoba" },
  on: { fr: "Ontario", en: "Ontario" },
  qc: { fr: "Québec", en: "Quebec" },
  nb: { fr: "Nouveau-Brunswick", en: "New Brunswick" },
  ns: { fr: "Nouvelle-Écosse", en: "Nova Scotia" },
  pe: { fr: "Île-du-Prince-Édouard", en: "Prince Edward Island" },
  nl: { fr: "Terre-Neuve-et-Labrador", en: "Newfoundland and Labrador" },
  yt: { fr: "Yukon", en: "Yukon" },
  nt: { fr: "Territoires du Nord-Ouest", en: "Northwest Territories" },
  nu: { fr: "Nunavut", en: "Nunavut" },
};

export function estJuridiction(code: string): code is Juridiction {
  return (JURIDICTIONS as readonly string[]).includes(code);
}
