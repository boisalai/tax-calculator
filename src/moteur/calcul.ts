/**
 * Calcul de l'impôt d'un particulier pour une province et une année.
 *
 * Portée : une personne seule, résidente toute l'année, avec le crédit
 * personnel de base, le crédit pour dividendes et les réductions pour faible
 * revenu. L'ordre des étapes suit les formulaires T1, 428 (provinces) et T691
 * de l'ARC, et TP-1 et TP-776.42 de Revenu Québec.
 * Aucun arrondi n'est fait ici : l'affichage s'en charge.
 *
 * Une règle dont un paramètre n'est pas publié n'est pas appliquée ; elle est
 * alors nommée dans `Resultat.nonPublie`.
 */
import type { Bareme, BaremeCommun, MontantDeBase, Tranche } from "./bareme";
import type { Juridiction } from "./juridictions";

/** Tous les montants sont réels : dividendes non majorés, gains en capital entiers. */
export interface Revenus {
  emploi: number;
  autres: number;
  gains: number;
  divDet: number;
  divNonDet: number;
  deductions: number;
}

export type TypeRevenu = "autres" | "emploi" | "gains" | "divDet" | "divNonDet";

export interface Options {
  /** Compter les cotisations salariales, leurs crédits et déductions, et le montant pour emploi. */
  cotisations: boolean;
  /** Compter la contribution-santé de l'Ontario. */
  primeSante: boolean;
  /** Appliquer les réductions provinciales pour faible revenu. */
  reductions: boolean;
}

export const OPTIONS_USUELLES: Options = { cotisations: false, primeSante: false, reductions: true };
export const AUCUN_REVENU: Revenus = { emploi: 0, autres: 0, gains: 0, divDet: 0, divNonDet: 0, deductions: 0 };

export interface DetailCotisations {
  pensionBase: number;
  pensionSuppl: number;
  ae: number;
  rqap: number;
  total: number;
}

export interface DetailFederal {
  revenuImposable: number;
  impotTranches: number;
  creditBase: number;
  creditEmploi: number;
  creditDividendes: number;
  impotDeBase: number;
  abattement: number;
  impot: number;
}

export interface DetailProvincial {
  revenuImposable: number;
  impotTranches: number;
  creditBase: number;
  creditEmploi: number;
  surtaxe: number;
  creditDividendes: number;
  reduction: number;
  primeSante: number;
  impot: number;
}

export interface DetailImr {
  revenuRajuste: number;
  montantMinimum: number;
  /** Impôt à ajouter à l'impôt ordinaire ; 0 si l'IMR ne s'applique pas. */
  federal: number;
  /** `null` : la part provinciale n'est pas publiée pour cette année. */
  provincial: number | null;
  total: number;
}

/** Règle laissée de côté faute de valeur officielle. */
export type RegleNonPubliee = "creditDet" | "creditNonDet" | "reduction" | "imrProvincial";

export interface Resultat {
  juridiction: Juridiction;
  revenuReel: number;
  cotisations: DetailCotisations;
  federal: DetailFederal;
  provincial: DetailProvincial;
  impot: number;
  apresImpot: number;
  /** Impôt ÷ revenu réel, avant déductions. */
  tauxMoyen: number;
  /** `null` : l'impôt minimum fédéral n'est pas publié pour cette année. */
  imr: DetailImr | null;
  /** Règles qui touchent ce calcul, mais dont la valeur n'est pas publiée. */
  nonPublie: RegleNonPubliee[];
  /** Faux si l'impôt affiché serait trompeur : il y a des dividendes, mais pas de crédit publié. */
  complet: boolean;
}

const auMoinsZero = (x: number) => Math.max(0, x);

export function impotParTranches(revenu: number, tranches: Tranche[]): number {
  let impot = 0;
  for (let i = 0; i < tranches.length; i++) {
    const { seuil, taux } = tranches[i]!;
    if (revenu <= seuil) break;
    const plafond = tranches[i + 1]?.seuil ?? Infinity;
    impot += (Math.min(revenu, plafond) - seuil) * taux;
  }
  return impot;
}

export function montantDeBase(revenuNet: number, m: MontantDeBase): number {
  if (revenuNet <= m.debut) return m.max;
  if (revenuNet >= m.fin) return m.min;
  return m.max - ((revenuNet - m.debut) * (m.max - m.min)) / (m.fin - m.debut);
}

function cotisationsSalariales(emploi: number, qc: boolean, b: Bareme): DetailCotisations {
  const c = b.cotisations;
  const gains = auMoinsZero(Math.min(emploi, c.mga) - c.exemption);
  const gainsSuppl = auMoinsZero(Math.min(emploi, c.mgas) - c.mga);
  const pensionBase = gains * (qc ? c.rrqBase : c.rpcBase);
  const pensionSuppl = gains * c.suppl1 + gainsSuppl * c.suppl2;
  const ae = Math.min(emploi, c.aeMax) * (qc ? c.aeQc : c.ae);
  const rqap = qc ? Math.min(emploi, c.rqapMax) * c.rqap : 0;
  return { pensionBase, pensionSuppl, ae, rqap, total: pensionBase + pensionSuppl + ae + rqap };
}

const SANS_COTISATIONS: DetailCotisations = { pensionBase: 0, pensionSuppl: 0, ae: 0, rqap: 0, total: 0 };

function primeSante(revenu: number, paliers: { seuil: number; max: number; taux: number }[]): number {
  let prime = 0;
  let precedent = 0;
  for (const p of paliers) {
    if (revenu <= p.seuil) break;
    prime = Math.min(p.max, precedent + (revenu - p.seuil) * p.taux);
    precedent = p.max;
  }
  return prime;
}

export function calculer(j: Juridiction, b: Bareme, r: Revenus, o: Options = OPTIONS_USUELLES): Resultat {
  const fed = b.federal;
  const prov = b.provinces[j];
  const qc = j === "qc";

  // 1. Cotisations salariales. La part supplémentaire du RPC ou du RRQ se déduit du revenu ;
  //    le reste donne droit à un crédit.
  const cot = o.cotisations ? cotisationsSalariales(r.emploi, qc, b) : SANS_COTISATIONS;
  const creditables = cot.pensionBase + cot.ae + cot.rqap;

  // 2. Revenu imposable : gains à moitié, dividendes majorés.
  const detMajore = r.divDet * (1 + fed.majorationDet);
  const nonDetMajore = r.divNonDet * (1 + fed.majorationNonDet);
  const total = r.emploi + r.autres + r.gains * fed.inclusionGains + detMajore + nonDetMajore;
  const imposableFed = auMoinsZero(total - r.deductions - cot.pensionSuppl);
  const travailleur = o.cotisations ? prov.deductionTravailleur : null;
  const deductionTravailleur = travailleur ? Math.min(r.emploi * travailleur.taux, travailleur.max) : 0;
  const imposableProv = auMoinsZero(imposableFed - deductionTravailleur);

  const creditBase = (bar: BaremeCommun, revenu: number) => bar.tauxCredits * montantDeBase(revenu, bar.montantDeBase);
  const creditEmploi = (bar: BaremeCommun) =>
    o.cotisations ? bar.tauxCredits * (creditables + Math.min(r.emploi, bar.montantEmploi)) : 0;
  const creditDividendes = (bar: BaremeCommun) => detMajore * (bar.creditDet ?? 0) + nonDetMajore * (bar.creditNonDet ?? 0);

  // 3. Impôt fédéral.
  const f = {
    impotTranches: impotParTranches(imposableFed, fed.tranches),
    creditBase: creditBase(fed, imposableFed),
    creditEmploi: creditEmploi(fed),
    creditDividendes: creditDividendes(fed),
  };
  const impotDeBase = auMoinsZero(f.impotTranches - f.creditBase - f.creditEmploi - f.creditDividendes);
  const abattement = qc ? impotDeBase * fed.abattementQc : 0;
  const federal: DetailFederal = {
    revenuImposable: imposableFed,
    ...f,
    impotDeBase,
    abattement,
    impot: impotDeBase - abattement,
  };

  // 4. Impôt provincial. Au Québec, le montant de base couvre déjà les cotisations.
  const p = {
    impotTranches: impotParTranches(imposableProv, prov.tranches),
    creditBase: creditBase(prov, imposableProv),
    creditEmploi: qc ? 0 : creditEmploi(prov),
    creditDividendes: creditDividendes(prov),
  };
  const apresCredits = auMoinsZero(p.impotTranches - p.creditBase - p.creditEmploi);
  // La surtaxe se calcule avant le crédit pour dividendes (formulaire ON428, partie C).
  const surtaxe = surtaxeSur(apresCredits, prov.surtaxe);
  const avantReduction = auMoinsZero(apresCredits + surtaxe - p.creditDividendes);
  let reduction = 0;
  if (o.reductions && prov.reduction) {
    const { montant, seuil, taux } = prov.reduction;
    reduction = auMoinsZero(montant - auMoinsZero(imposableProv - seuil) * taux);
  }
  if (o.reductions && prov.reductionDouble > 0) reduction += auMoinsZero(2 * prov.reductionDouble - avantReduction);
  reduction = Math.min(reduction, avantReduction);
  const prime = o.primeSante ? primeSante(imposableProv, prov.primeSante) : 0;
  const provincial: DetailProvincial = {
    revenuImposable: imposableProv,
    ...p,
    surtaxe,
    reduction,
    primeSante: prime,
    impot: avantReduction - reduction + prime,
  };

  // 5. Impôt minimum de remplacement (estimation, jamais incluse dans le total).
  const imr = impotMinimum({
    j, b, r, deductionTravailleur, apresCredits, surtaxe, impotDeBase,
    suppl: cot.pensionSuppl,
    creditsFed: f.creditBase + f.creditEmploi,
    creditsProv: p.creditBase,
    ordinaireProv: avantReduction - reduction,
  });

  const nonPublie: RegleNonPubliee[] = [];
  if (r.divDet > 0 && (prov.creditDet === null || fed.creditDet === null)) nonPublie.push("creditDet");
  if (r.divNonDet > 0 && (prov.creditNonDet === null || fed.creditNonDet === null)) nonPublie.push("creditNonDet");
  if (o.reductions && prov.reductionNonPubliee && avantReduction > 0) nonPublie.push("reduction");
  if (imr && imr.provincial === null) nonPublie.push("imrProvincial");

  const revenuReel = r.emploi + r.autres + r.gains + r.divDet + r.divNonDet;
  const impot = federal.impot + provincial.impot;
  return {
    juridiction: j,
    revenuReel,
    cotisations: cot,
    federal,
    provincial,
    impot,
    apresImpot: revenuReel - impot - cot.total,
    tauxMoyen: revenuReel > 0 ? impot / revenuReel : 0,
    imr,
    nonPublie,
    complet: !nonPublie.includes("creditDet") && !nonPublie.includes("creditNonDet"),
  };
}

/**
 * Impôt minimum : le revenu compte les gains en capital en entier et les
 * dividendes sans majoration ; les crédits de base ne valent qu'en partie et le
 * crédit pour dividendes ne vaut rien.
 */
function impotMinimum(x: {
  j: Juridiction;
  b: Bareme;
  r: Revenus;
  deductionTravailleur: number;
  apresCredits: number;
  surtaxe: number;
  impotDeBase: number;
  suppl: number;
  creditsFed: number;
  creditsProv: number;
  ordinaireProv: number;
}): DetailImr | null {
  const fed = x.b.federal;
  const prov = x.b.provinces[x.j];
  const regle = fed.imr;
  if (!regle) return null;
  const { r } = x;
  const revenuRajuste = auMoinsZero(
    r.emploi + r.autres + r.gains + r.divDet + r.divNonDet - r.deductions - x.suppl * regle.deductions,
  );
  const minimum = (rajuste: number, exemption: number, taux: number, credits: number) =>
    auMoinsZero(auMoinsZero(rajuste - exemption) * taux - credits * regle.credits);
  const montantMinimum = minimum(revenuRajuste, regle.exemption, regle.taux, x.creditsFed);
  const excedent = auMoinsZero(montantMinimum - x.impotDeBase);
  const federal = excedent * (x.j === "qc" ? 1 - fed.abattementQc : 1);

  let provincial: number | null = null;
  if (prov.imr && prov.imr.exemption !== null) {
    // Québec : calcul distinct, avec son propre taux et sa propre exemption (TP-776.42).
    const rajusteProv = revenuRajuste - x.deductionTravailleur * regle.deductions;
    provincial = auMoinsZero(
      minimum(rajusteProv, prov.imr.exemption, prov.imr.taux, x.creditsProv) - x.ordinaireProv,
    );
  } else if (prov.imr) {
    // Ailleurs : un pourcentage de l'excédent fédéral, soumis à la surtaxe s'il y en a une (T3ON, graphique 2).
    const ajout = excedent * prov.imr.taux;
    provincial = ajout + surtaxeSur(x.apresCredits + ajout, prov.surtaxe) - x.surtaxe;
  }
  return { revenuRajuste, montantMinimum, federal, provincial, total: federal + (provincial ?? 0) };
}

function surtaxeSur(impot: number, paliers: Tranche[]): number {
  return paliers.reduce((s, t) => s + auMoinsZero(impot - t.seuil) * t.taux, 0);
}

/** Impôt (et cotisations) sur un montant additionnel d'un type de revenu donné. */
export function impotAdditionnel(
  j: Juridiction,
  b: Bareme,
  r: Revenus,
  o: Options,
  type: TypeRevenu,
  montant: number,
): number {
  const charge = (x: Resultat) => x.impot + x.cotisations.total;
  return charge(calculer(j, b, { ...r, [type]: r[type] + montant }, o)) - charge(calculer(j, b, r, o));
}

/**
 * Taux marginal sur le prochain dollar, ou `null` si le crédit pour dividendes
 * n'est pas publié. Le moteur est linéaire par morceaux : un pas d'un cent est exact.
 */
export function tauxMarginal(j: Juridiction, b: Bareme, r: Revenus, o: Options, type: TypeRevenu): number | null {
  const credit = type === "divDet" ? "creditDet" : type === "divNonDet" ? "creditNonDet" : null;
  if (credit && (b.federal[credit] === null || b.provinces[j][credit] === null)) return null;
  // Un crédit inconnu peut changer l'impôt sur tous les revenus, pas seulement sur les dividendes.
  if (!calculer(j, b, r, o).complet) return null;
  const pas = 0.01;
  return impotAdditionnel(j, b, r, o, type, pas) / pas;
}
