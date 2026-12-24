/** Sites des gouvernements et des assemblées législatives admis comme source d'un paramètre. */
export const DOMAINES_OFFICIELS = [
  "canada.ca",
  "gc.ca",
  "quebec.ca",
  "gouv.qc.ca",
  "revenuquebec.ca",
  "ontario.ca",
  "gov.bc.ca",
  "alberta.ca",
  "saskatchewan.ca",
  "gov.mb.ca",
  "gnb.ca",
  "novascotia.ca",
  "nslegislature.ca",
  "princeedwardisland.ca",
  "gov.nl.ca",
  "assembly.nl.ca",
  "yukon.ca",
  "gov.nt.ca",
  "gov.nu.ca",
  "nunavutlegislation.ca",
] as const;

export function estOfficielle(adresse: string): boolean {
  let hote: string;
  try {
    const url = new URL(adresse);
    if (url.protocol !== "https:") return false;
    hote = url.hostname.toLowerCase();
  } catch {
    return false;
  }
  return DOMAINES_OFFICIELS.some((d) => hote === d || hote.endsWith(`.${d}`));
}
