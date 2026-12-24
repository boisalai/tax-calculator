import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Bareme } from "../moteur/bareme";
import { AUCUN_REVENU, calculer, tauxMarginal } from "../moteur/calcul";
import { JURIDICTIONS, NOMS, type Juridiction } from "../moteur/juridictions";
import { paliersCombines, type Palier } from "../moteur/paliers";
import { Annees, Choix } from "./Choix";
import { Drapeau } from "./Drapeau";
import type { Saisie } from "./etat";
import { dollars, dollarsCourts, pourcent } from "./format";
import type { Langue, Textes } from "./textes";

type Mesure = "marginal" | "moyen";
const TYPES = ["autres", "gains", "divDet", "divNonDet"] as const;
type Type = (typeof TYPES)[number];
const ETENDUES = ["100000", "300000", "1200000"] as const;

const M = { haut: 16, droite: 18, bas: 44, gauche: 50 };

interface Props {
  t: Textes;
  langue: Langue;
  bareme: Bareme;
  saisie: Saisie;
  modifier: (m: Partial<Saisie>) => void;
  annees: string[];
}

export function Courbes({ t, langue, bareme, saisie, modifier, annees }: Props) {
  // Quatre places fixes : une province garde sa couleur quand on en retire une autre.
  const [places, setPlaces] = useState<(Juridiction | null)[]>(["qc", "on", "ab", "ns"]);
  const [mesure, setMesure] = useState<Mesure>("marginal");
  const [type, setType] = useState<Type>("autres");
  const [etendue, setEtendue] = useState<(typeof ETENDUES)[number]>("300000");
  const [lu, setLu] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const cadre = useRef<HTMLDivElement>(null);
  // Le dessin suit la largeur de la page : le texte garde sa taille.
  const [L, setL] = useState(960);
  const H = Math.min(440, Math.max(280, L * 0.45));
  const vide = places.every((p) => p === null);
  useEffect(() => {
    if (!cadre.current) return;
    const observateur = new ResizeObserver(([e]) => setL(Math.max(280, Math.round(e!.contentRect.width))));
    observateur.observe(cadre.current);
    return () => observateur.disconnect();
  }, [vide]);
  const maximum = Number(etendue);

  const paliers = useMemo(() => {
    const o = { cotisations: false, primeSante: saisie.primeSante, reductions: true };
    return Object.fromEntries(JURIDICTIONS.map((j) => [j, paliersCombines(j, bareme, o)])) as Record<Juridiction, Palier[]>;
  }, [bareme, saisie.primeSante]);
  const options = { cotisations: false, primeSante: saisie.primeSante, reductions: true };
  const series = places.flatMap((j, place) => (j ? [{ j, place, paliers: paliers[j] }] : []));

  const valeur = (j: Juridiction, x: number): number | null => {
    const r = { ...AUCUN_REVENU, autres: x };
    return mesure === "moyen" ? calculer(j, bareme, r, options).tauxMoyen : tauxMarginal(j, bareme, r, options, type);
  };
  const tousTaux = series.flatMap((s) => s.paliers.filter((p) => p.de < maximum).map((p) => p.taux[type] ?? 0));
  const bas = mesure === "marginal" ? Math.min(0, Math.floor(Math.min(0, ...tousTaux) * 10) / 10) : 0;
  const haut = 0.6;
  const px = (x: number) => M.gauche + (x / maximum) * (L - M.gauche - M.droite);
  const py = (v: number) => M.haut + ((haut - v) / (haut - bas)) * (H - M.haut - M.bas);

  const trace = (j: Juridiction, liste: Palier[]): string => {
    if (mesure === "moyen") {
      const n = 240;
      return Array.from({ length: n + 1 }, (_, i) => (i / n) * maximum)
        .map((x, i) => `${i ? "L" : "M"}${px(x).toFixed(1)} ${py(valeur(j, x) ?? 0).toFixed(1)}`)
        .join("");
    }
    return liste
      .filter((p) => p.de < maximum && p.taux[type] !== null)
      .map((p, i) => `${i ? "L" : "M"}${px(p.de).toFixed(1)} ${py(p.taux[type]!).toFixed(1)}H${px(Math.min(p.a, maximum)).toFixed(1)}`)
      .join("");
  };

  const basculer = (j: Juridiction) =>
    setPlaces((p) => {
      if (p.includes(j)) return p.map((x) => (x === j ? null : x));
      const libre = p.indexOf(null);
      return libre < 0 ? p : p.map((x, i) => (i === libre ? j : x));
    });
  const complet = !places.includes(null);
  const pas = maximum / 100;
  const viser = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * L;
    const v = ((x - M.gauche) / (L - M.gauche - M.droite)) * maximum;
    setLu(v < 0 || v > maximum ? null : Math.round(v / pas) * pas);
  };
  const clavier = (e: KeyboardEvent) => {
    const saut = { ArrowLeft: -pas, ArrowRight: pas, PageDown: -10 * pas, PageUp: 10 * pas }[e.key];
    if (!saut) return;
    e.preventDefault();
    setLu((v) => Math.min(maximum, Math.max(0, (v ?? maximum / 3) + saut)));
  };
  const lignesY = Array.from({ length: Math.round((haut - bas) / 0.1) + 1 }, (_, i) => bas + i * 0.1);
  const reperes = [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => f * maximum);
  const manquantes = mesure === "marginal" && series.filter((s) => s.paliers.some((p) => p.taux[type] === null));

  return (
    <>
      <section className="saisie">
        <Annees t={t} annees={annees} annee={saisie.annee} onChange={(annee) => modifier({ annee })} />
        <Choix nom={t.courbes.mesure} valeur={mesure} options={[["marginal", t.courbes.mesures.marginal], ["moyen", t.courbes.mesures.moyen]]} onChange={setMesure} />
        <Choix nom={t.courbes.jusqua} valeur={etendue} options={ETENDUES.map((x) => [x, dollarsCourts(Number(x), langue)])} onChange={setEtendue} />
        {mesure === "marginal" && <Choix nom={t.courbes.type} valeur={type} options={TYPES.map((x) => [x, t.types[x]])} onChange={setType} />}
        <fieldset className="provinces">
          <legend>{t.courbes.choisir}</legend>
          <div>
            {JURIDICTIONS.map((j) => {
              const place = places.indexOf(j);
              return (
                <label key={j}>
                  <input type="checkbox" checked={place >= 0} disabled={place < 0 && complet} onChange={() => basculer(j)} />
                  <span><Drapeau j={j} /> {NOMS[j][langue]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      </section>
      <h2>{t.courbes.titre}</h2>
      {vide ? (
        <p className="texte">{t.courbes.aucune}</p>
      ) : (
        <figure className="graphique">
          <ul className="series">
            {series.map((s) => {
              const v = lu === null ? undefined : valeur(s.j, lu);
              return (
                <li key={s.j}>
                  <span className="cle" data-place={s.place} />
                  {NOMS[s.j][langue]}
                  {v !== undefined && <strong>{v === null ? t.np : pourcent(v, langue)}</strong>}
                </li>
              );
            })}
            {lu !== null && <li className="lecture">{t.courbes.revenu} {dollars(lu, langue)}</li>}
          </ul>
          <div ref={cadre}>
          <svg
            ref={svg}
            viewBox={`0 0 ${L} ${H}`}
            role="img"
            tabIndex={0}
            aria-label={`${t.courbes.mesures[mesure]}, ${saisie.annee} : ${series.map((s) => NOMS[s.j][langue]).join(", ")}. ${t.courbes.aide}`}
            onPointerMove={viser}
            onPointerLeave={() => setLu(null)}
            onKeyDown={clavier}
            onBlur={() => setLu(null)}
          >
            {lignesY.map((v) => (
              <g key={v}>
                <line className={Math.abs(v) < 1e-9 ? "zero" : "grille"} x1={M.gauche} x2={L - M.droite} y1={py(v)} y2={py(v)} />
                <text x={M.gauche - 10} y={py(v) + 4} textAnchor="end">{pourcent(v, langue, 0)}</text>
              </g>
            ))}
            {reperes.map((x) => (
              <text key={x} x={px(x)} y={H - M.bas + 20} textAnchor="middle">{dollarsCourts(x, langue)}</text>
            ))}
            <text x={(M.gauche + L - M.droite) / 2} y={H - 4} textAnchor="middle">{t.courbes.axeX}</text>
            {series.map((s) => <path key={s.j} className="courbe" data-place={s.place} d={trace(s.j, s.paliers)} />)}
            {lu !== null && (
              <>
                <line className="reticule" x1={px(lu)} x2={px(lu)} y1={M.haut} y2={H - M.bas} />
                {series.map((s) => {
                  const v = valeur(s.j, lu);
                  return v !== null && <circle key={s.j} className="point" data-place={s.place} cx={px(lu)} cy={py(v)} r={5} />;
                })}
              </>
            )}
          </svg>
          </div>
          <figcaption>{t.courbes.aide}</figcaption>
          {manquantes && manquantes.length > 0 && <p className="avis">{manquantes.map((s) => NOMS[s.j][langue]).join(", ")} : {t.npLegende}</p>}
          <details>
            <summary>{t.courbes.tableau}</summary>
            <div className="defilant">
              <table className="bareme">
                <thead>
                  <tr>
                    <th scope="col">{t.courbes.revenu}</th>
                    {series.map((s) => <th key={s.j} scope="col">{NOMS[s.j][langue]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 21 }, (_, i) => (i / 20) * maximum).map((x) => (
                    <tr key={x}>
                      <th scope="row">{dollars(x, langue)}</th>
                      {series.map((s) => {
                        const v = valeur(s.j, x);
                        return <td key={s.j}>{v === null ? t.np : pourcent(v, langue)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </figure>
      )}
    </>
  );
}
