import type { Langue } from "./textes";

const LOCALE: Record<Langue, string> = { fr: "fr-CA", en: "en-CA" };
const cache = new Map<string, Intl.NumberFormat>();

function formateur(l: Langue, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const cle = l + JSON.stringify(options);
  let f = cache.get(cle);
  if (!f) cache.set(cle, (f = new Intl.NumberFormat(LOCALE[l], options)));
  return f;
}

/**
 * Prépare un nombre à l'arrondi d'affichage. Un taux de 53,305 % doit toujours
 * donner 53,31 %, même si le calcul en virgule flottante donne 53,3049999 %.
 * Évite aussi « -0 » quand un petit négatif s'arrondit à zéro.
 */
export const net = (x: number, decimales: number) => {
  const y = x + Math.sign(x) * 10 ** -(decimales + 3);
  return Math.abs(y) < 0.5 * 10 ** -decimales ? 0 : y;
};

export const dollars = (x: number, l: Langue, decimales = 0) =>
  formateur(l, { style: "currency", currency: "CAD", currencyDisplay: "narrowSymbol", minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(net(x, decimales));

export const pourcent = (x: number, l: Langue, decimales = 2) =>
  formateur(l, { style: "percent", minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(net(x, decimales + 2));

export const nombre = (x: number, l: Langue, decimales = 0) =>
  formateur(l, { maximumFractionDigits: decimales }).format(net(x, decimales));

/** Repère d'axe : « 100 k$ », « 1,5 M$ ». */
export function dollarsCourts(x: number, l: Langue): string {
  if (x === 0) return dollars(0, l);
  const [v, suffixe] = x >= 1_000_000 ? [x / 1_000_000, "M"] : [x / 1_000, "k"];
  const n = nombre(v, l, 2);
  return l === "fr" ? `${n}\u00a0${suffixe}$` : `$${n}${suffixe}`;
}

export function date(iso: string, l: Langue): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(LOCALE[l], { dateStyle: "long" }).format(d);
}
