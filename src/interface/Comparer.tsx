import { Fragment, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { Bareme } from "../moteur/bareme";
import { calculer, tauxMarginal, type Resultat } from "../moteur/calcul";
import { JURIDICTIONS, NOMS, type Juridiction } from "../moteur/juridictions";
import type { FichierParametres } from "../moteur/parametres-csv";
import { paliersCombines, type Palier } from "../moteur/paliers";
import { ChampMontant } from "./ChampMontant";
import { Detail } from "./Detail";
import { Drapeau } from "./Drapeau";
import { ecrireLien, optionsDe, revenusDe, type Mode, type Saisie } from "./etat";
import { dollars, dollarsCourts, net, pourcent } from "./format";
import { Annees, Choix } from "./Choix";
import type { ColonneTri, Langue, Textes } from "./textes";

const MARGINAUX = ["autres", "gains", "divDet", "divNonDet"] as const;
const COLONNES: ColonneTri[] = ["nom", "impot", "apresImpot", "tauxMoyen", ...MARGINAUX];
const estMarginal = (c: ColonneTri): c is (typeof MARGINAUX)[number] => (MARGINAUX as readonly string[]).includes(c);
/** Taux qui donne la teinte la plus foncée. */
const TAUX_PLEIN = 0.55;
const teinte = (taux: number) => ({ "--t": Math.min(1, Math.max(0, taux / TAUX_PLEIN)).toFixed(3) }) as CSSProperties;

interface Ligne {
  j: Juridiction;
  nom: string;
  x: Resultat;
  marginaux: Record<(typeof MARGINAUX)[number], number | null>;
  paliers: Palier[];
}

/** Étendue de l'axe : 400 000 $, ou plus si le revenu le demande. */
function etendue(revenu: number): number {
  if (revenu <= 380_000) return 400_000;
  const puissance = 10 ** Math.floor(Math.log10(revenu));
  return [1.5, 2, 3, 5, 7.5, 10, 15].map((m) => m * puissance).find((x) => x >= revenu * 1.1)!;
}

interface Props {
  t: Textes;
  langue: Langue;
  bareme: Bareme;
  fichier: FichierParametres;
  saisie: Saisie;
  modifier: (m: Partial<Saisie>) => void;
  annees: string[];
  province: Juridiction;
  voirBareme: (j: Juridiction) => void;
}

export function Comparer({ t, langue, bareme, fichier, saisie, modifier, annees, province, voirBareme }: Props) {
  const [tri, setTri] = useState<{ colonne: ColonneTri; sens: 1 | -1 } | null>(null);
  const [ouverte, setOuverte] = useState<Juridiction | null>(null);
  const [copie, setCopie] = useState(false);
  const revenus = useMemo(() => revenusDe(saisie), [saisie]);
  const options = useMemo(() => optionsDe(saisie), [saisie]);
  const parImposable = saisie.mode === "imposable";

  const maximum = etendue(
    parImposable ? saisie.imposable : Math.max(...JURIDICTIONS.map((j) => calculer(j, bareme, revenus, options).federal.revenuImposable)),
  );
  const paliers = useMemo(() => {
    const o = { cotisations: false, primeSante: options.primeSante, reductions: true };
    return Object.fromEntries(JURIDICTIONS.map((j) => [j, paliersCombines(j, bareme, o)])) as Record<Juridiction, Palier[]>;
  }, [bareme, options.primeSante]);

  const lignes = useMemo<Ligne[]>(() => {
    const liste = JURIDICTIONS.map((j) => ({
      j,
      nom: NOMS[j][langue],
      x: calculer(j, bareme, revenus, options),
      marginaux: Object.fromEntries(MARGINAUX.map((type) => [type, tauxMarginal(j, bareme, revenus, options, type)])) as Ligne["marginaux"],
      paliers: paliers[j],
    }));
    if (!tri) return liste;
    const valeur = (l: Ligne): number | null => {
      const c = tri.colonne;
      if (estMarginal(c)) return l.marginaux[c];
      if (c === "nom") return 0;
      return l.x.complet ? l.x[c] : null;
    };
    return liste.sort((a, b) => {
      if (tri.colonne === "nom") return tri.sens * a.nom.localeCompare(b.nom, langue);
      const [va, vb] = [valeur(a), valeur(b)];
      // Une valeur non publiée va toujours à la fin.
      if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
      return tri.sens * (va - vb);
    });
  }, [bareme, revenus, options, paliers, tri, langue]);

  const comparables = lignes.filter((l) => l.x.complet);
  const revenuReel = lignes[0]!.x.revenuReel;
  const resume = (() => {
    if (revenuReel <= 0 || comparables.length === 0) return t.resumeVide;
    const ordre = [...comparables].sort((a, b) => a.x.impot - b.x.impot);
    const [bas, haut] = [ordre[0]!, ordre.at(-1)!];
    const revenu = t.resumeRevenu[saisie.mode](dollars(revenuReel, langue));
    const absents = JURIDICTIONS.filter((j) => !comparables.some((l) => l.j === j)).map((j) => NOMS[j][langue]);
    if (haut.x.impot < 0.5 && absents.length === 0) return t.resumeNul(revenu);
    const phrase = t.resume(
      revenu,
      dollars(bas.x.impot, langue), bas.nom,
      dollars(haut.x.impot, langue), haut.nom,
      dollars(haut.x.impot - bas.x.impot, langue),
    );
    return absents.length ? phrase + t.resumeSans(absents.join(", ")) : phrase;
  })();

  const changerMode = (mode: Mode) =>
    modifier(mode === "types" ? { mode, revenus: { ...saisie.revenus, emploi: saisie.revenus.emploi || saisie.imposable } } : { mode });

  const copier = async () => {
    const lien = ecrireLien(location.href, saisie, langue, "comparer", ouverte ?? province);
    try {
      await navigator.clipboard.writeText(lien);
      setCopie(true);
      setTimeout(() => setCopie(false), 2_500);
    } catch {
      location.hash = lien.split("#")[1]!;
    }
  };

  const exporter = () => {
    const nb = (v: number | null, d: number) => (v === null ? t.np : langue === "fr" ? net(v, d).toFixed(d).replace(".", ",") : net(v, d).toFixed(d));
    const s = langue === "fr" ? ";" : ",";
    const table = [
      [saisie.annee, ...COLONNES.slice(1).map((c) => t.colonnes[c])],
      ...lignes.map((l) => [
        l.nom,
        nb(l.x.complet ? l.x.impot : null, 2),
        nb(l.x.complet ? l.x.apresImpot : null, 2),
        nb(l.x.complet ? l.x.tauxMoyen * 100 : null, 2),
        ...MARGINAUX.map((m) => nb(l.marginaux[m] === null ? null : l.marginaux[m]! * 100, 2)),
      ]),
    ];
    telecharger(`impot-${saisie.annee}.csv`, "\ufeff" + table.map((r) => r.join(s)).join("\n") + "\n");
  };

  const nonPublie = lignes.some((l) => !l.x.complet || MARGINAUX.some((m) => l.marginaux[m] === null));
  const imr = lignes.some((l) => (l.x.imr?.total ?? 0) > 0.5);
  const note = lignes.some((l) => reductionManque(l.x, bareme));
  const graduations = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maximum);

  return (
    <>
      <section className="saisie" aria-label={t.mode.nom}>
        <Annees t={t} annees={annees} annee={saisie.annee} onChange={(annee) => modifier({ annee })} />
        <Choix
          nom={t.mode.nom}
          valeur={saisie.mode}
          options={[["imposable", t.mode.imposable], ["types", t.mode.types]]}
          onChange={changerMode}
        />
        {parImposable ? (
          <ChampMontant grand etiquette={t.revenuImposable} valeur={saisie.imposable} langue={langue} onChange={(imposable) => modifier({ imposable })} />
        ) : (
          <div className="saisie-types">
            {(["emploi", "autres", "gains", "divDet", "divNonDet", "deductions"] as const).map((cle) => (
              <ChampMontant
                key={cle}
                etiquette={t.revenus[cle]}
                valeur={saisie.revenus[cle]}
                langue={langue}
                onChange={(v) => modifier({ revenus: { ...saisie.revenus, [cle]: v } })}
              />
            ))}
            <p className="aide">{t.aideRevenus}</p>
          </div>
        )}
        <div className="cases">
          {!parImposable && (
            <label>
              <input type="checkbox" checked={saisie.cotisations} onChange={(e) => modifier({ cotisations: e.target.checked })} />
              {t.cotisations}
            </label>
          )}
          <label>
            <input type="checkbox" checked={saisie.primeSante} onChange={(e) => modifier({ primeSante: e.target.checked })} />
            {t.primeSante}
          </label>
        </div>
      </section>

      <p className="resume" aria-live="polite">{resume}</p>

      <label className="tri-etroit">
        {t.trier}
        <select
          value={tri?.colonne ?? ""}
          onChange={(e) => {
            const colonne = e.target.value as ColonneTri | "";
            setTri(colonne ? { colonne, sens: colonne === "apresImpot" ? -1 : 1 } : null);
          }}
        >
          <option value="">{t.ordreOuestEst}</option>
          {COLONNES.map((c) => (
            <option key={c} value={c}>{estMarginal(c) ? `${t.echelle}, ${t.types[c].toLowerCase()}` : t.colonnes[c]}</option>
          ))}
        </select>
      </label>

      <table className="tableau" role="table">
        <caption className="invisible">{t.tableau}, {saisie.annee}</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col" className="c-nom" aria-sort={ordreAria(tri, "nom")}>
              <BoutonTri c="nom" t={t} tri={tri} setTri={setTri} />
            </th>
            <th role="columnheader" scope="col" className="c-bande">
              <span className="bande-titre">{t.bande}</span>
              <div className="axe">
                {graduations.map((g, i) => (
                  <span key={i} style={{ left: `${(i / 4) * 100}%` }}>{dollarsCourts(g, langue)}</span>
                ))}
              </div>
              {parImposable && (
                <input
                  type="range"
                  className="curseur"
                  aria-label={t.curseur}
                  aria-valuetext={dollars(saisie.imposable, langue)}
                  min={0}
                  max={maximum}
                  step={maximum / 400}
                  value={Math.min(saisie.imposable, maximum)}
                  onChange={(e) => modifier({ imposable: Math.round(Number(e.target.value)) })}
                />
              )}
            </th>
            {COLONNES.slice(1).map((c) => (
              <th key={c} role="columnheader" scope="col" className={`c-nombre c-${c}`} aria-sort={ordreAria(tri, c)}>
                {c === "autres" && <span className="groupe">{t.groupeMarginal}</span>}
                <BoutonTri c={c} t={t} tri={tri} setTri={setTri} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {lignes.map((l) => {
            const active = ouverte === l.j;
            const texte = (v: string) => (l.x.complet ? v : <Np t={t} />);
            return (
              <Fragment key={l.j}>
                <tr role="row" className={active ? "ligne ligne-ouverte" : "ligne"}>
                  <th role="rowheader" scope="row" className="c-nom">
                    <button
                      type="button"
                      className="province"
                      aria-expanded={active}
                      aria-label={active ? t.detail.fermer(l.nom) : t.detail.ouvrir(l.nom)}
                      onClick={() => setOuverte(active ? null : l.j)}
                    >
                      <Drapeau j={l.j} />
                      <span>{l.nom}</span>
                    </button>
                  </th>
                  <td role="cell" className="c-bande">
                    <Bande
                      paliers={l.paliers}
                      maximum={maximum}
                      revenu={l.x.federal.revenuImposable}
                      langue={langue}
                      choisir={parImposable ? (imposable) => modifier({ imposable }) : undefined}
                    />
                  </td>
                  <td role="cell" className="c-nombre c-impot" data-titre={t.colonnes.impot}>
                    {texte(dollars(l.x.impot, langue))}
                    {reductionManque(l.x, bareme) && "*"}
                    {(l.x.imr?.total ?? 0) > 0.5 && <abbr className="imr" title={t.detail.imrTitre}>{t.imrEtiquette}</abbr>}
                  </td>
                  <td role="cell" className="c-nombre c-apresImpot" data-titre={t.colonnes.apresImpot}>{texte(dollars(l.x.apresImpot, langue))}</td>
                  <td role="cell" className="c-nombre c-tauxMoyen" data-titre={t.colonnes.tauxMoyen}>{texte(pourcent(l.x.tauxMoyen, langue, 1))}</td>
                  {MARGINAUX.map((m) => (
                    <td key={m} role="cell" className={`c-nombre c-${m}`} data-titre={t.colonnes[m]}>
                      {l.marginaux[m] === null ? <Np t={t} /> : pourcent(l.marginaux[m]!, langue)}
                    </td>
                  ))}
                </tr>
                {active && (
                  <tr role="row" className="ligne-detail">
                    <td role="cell" colSpan={COLONNES.length + 1}>
                      <Detail
                        t={t}
                        langue={langue}
                        x={l.x}
                        bareme={bareme}
                        fichier={fichier}
                        revenus={revenus}
                        options={options}
                        voirBareme={() => voirBareme(l.j)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <div className="sous-tableau">
        <div className="legende" aria-hidden="true">
          <span>{t.echelle}</span>
          {[0, 0.14, 0.25, 0.35, 0.45, 0.54].map((x) => (
            <span key={x} className="legende-case" style={teinte(x)}>{pourcent(x, langue, 0)}</span>
          ))}
        </div>
        <div className="actions">
          {tri && <button type="button" onClick={() => setTri(null)}>{t.ordreGeographique}</button>}
          <button type="button" onClick={copier}>{copie ? t.lienCopie : t.copierLien}</button>
          <button type="button" onClick={exporter}>{t.exporter}</button>
        </div>
      </div>
      <ul className="notes">
        <li className={parImposable ? "geste" : undefined}>{parImposable ? t.aideCurseur : t.aideRepere}</li>
        {options.cotisations && <li>{t.apresImpotLegende}</li>}
        {nonPublie && <li>{t.npLegende}</li>}
        {note && <li>{t.noteLegende}</li>}
        {imr && <li>{t.imrLegende}</li>}
      </ul>
    </>
  );
}

/**
 * Une réduction pour faible revenu non publiée ne mérite un astérisque que si le
 * revenu est modeste. Choix d'affichage seulement : sous la 2e tranche fédérale.
 */
function reductionManque(x: Resultat, b: Bareme): boolean {
  return x.nonPublie.includes("reduction") && x.provincial.revenuImposable < b.federal.tranches[1]!.seuil;
}

function Np({ t }: { t: Textes }) {
  return <abbr className="np" title={t.npLong}>{t.np}</abbr>;
}

function ordreAria(tri: { colonne: ColonneTri; sens: 1 | -1 } | null, c: ColonneTri) {
  return tri?.colonne === c ? (tri.sens === 1 ? "ascending" : "descending") : undefined;
}

function BoutonTri({ c, t, tri, setTri }: {
  c: ColonneTri;
  t: Textes;
  tri: { colonne: ColonneTri; sens: 1 | -1 } | null;
  setTri: (tri: { colonne: ColonneTri; sens: 1 | -1 }) => void;
}) {
  const actif = tri?.colonne === c;
  return (
    <button
      type="button"
      className="tri"
      title={t.trierPar(t.colonnes[c])}
      data-sens={actif ? tri.sens : undefined}
      onClick={() => setTri({ colonne: c, sens: actif && tri.sens === 1 ? -1 : 1 })}
    >
      {t.colonnes[c]}
    </button>
  );
}

function Bande({ paliers, maximum, revenu, langue, choisir }: {
  paliers: Palier[];
  maximum: number;
  revenu: number;
  langue: Langue;
  choisir: ((revenu: number) => void) | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [survol, setSurvol] = useState<number | null>(null);
  const position = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * maximum;
  };
  const visibles = paliers.filter((p) => p.de < maximum);
  const vise = survol === null ? null : visibles.findLast((p) => p.de <= survol)!;
  return (
    <div
      ref={ref}
      className={choisir ? "bande bande-active" : "bande"}
      onPointerDown={(e) => {
        if (!choisir) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        choisir(arrondir(position(e), maximum));
      }}
      onPointerMove={(e) => {
        const v = position(e);
        setSurvol(v);
        if (choisir && e.buttons === 1) choisir(arrondir(v, maximum));
      }}
      onPointerLeave={() => setSurvol(null)}
    >
      {visibles.map((p) => (
        <span
          key={p.de}
          className="palier"
          style={{ left: `${(p.de / maximum) * 100}%`, right: `${100 - (Math.min(p.a, maximum) / maximum) * 100}%`, ...teinte(p.taux.autres) }}
        />
      ))}
      <span className="repere" style={{ left: `${Math.min(1, revenu / maximum) * 100}%` }} />
      {vise && (
        <span className="bulle" style={{ left: `${Math.min(86, Math.max(14, (survol! / maximum) * 100))}%` }}>
          <strong>{pourcent(vise.taux.autres, langue)}</strong>{" "}
          {dollars(vise.de, langue)}{vise.a === Infinity ? " +" : ` – ${dollars(vise.a, langue)}`}
        </span>
      )}
    </div>
  );
}

const arrondir = (x: number, maximum: number) => {
  const pas = maximum / 400;
  return Math.round(Math.round(x / pas) * pas);
};

export function telecharger(nom: string, contenu: string): void {
  const url = URL.createObjectURL(new Blob([contenu], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nom });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
