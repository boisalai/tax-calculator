import { useMemo, type CSSProperties } from "react";
import type { Bareme } from "../moteur/bareme";
import { calculer } from "../moteur/calcul";
import { JURIDICTIONS, NOMS, type Juridiction } from "../moteur/juridictions";
import { paliersCombines } from "../moteur/paliers";
import { Annees } from "./Choix";
import { Drapeau } from "./Drapeau";
import { optionsDe, revenusDe, type Saisie } from "./etat";
import { dollars, pourcent } from "./format";
import type { Langue, Textes } from "./textes";

const TYPES = ["autres", "gains", "divDet", "divNonDet"] as const;

interface Props {
  t: Textes;
  langue: Langue;
  bareme: Bareme;
  saisie: Saisie;
  modifier: (m: Partial<Saisie>) => void;
  annees: string[];
  province: Juridiction;
  setProvince: (j: Juridiction) => void;
}

export function Baremes({ t, langue, bareme, saisie, modifier, annees, province, setProvince }: Props) {
  const options = { cotisations: false, primeSante: saisie.primeSante, reductions: true };
  const paliers = useMemo(
    () => paliersCombines(province, bareme, { cotisations: false, primeSante: saisie.primeSante, reductions: true }),
    [province, bareme, saisie.primeSante],
  );
  const revenu = calculer(province, bareme, revenusDe(saisie), optionsDe(saisie)).federal.revenuImposable;
  const nom = NOMS[province][langue];
  const nonPublie = paliers.some((p) => TYPES.some((x) => p.taux[x] === null));
  const reductionAbsente = calculer(province, bareme, { ...revenusDe(saisie), autres: 30_000 }, options).nonPublie.includes("reduction");
  return (
    <>
      <section className="saisie sans-impression">
        <Annees t={t} annees={annees} annee={saisie.annee} onChange={(annee) => modifier({ annee })} />
        <fieldset className="provinces">
          <legend>{t.baremes.choisir}</legend>
          <div>
            {JURIDICTIONS.map((j) => (
              <label key={j}>
                <input type="radio" name="province" checked={j === province} onChange={() => setProvince(j)} />
                <span><Drapeau j={j} /> {NOMS[j][langue]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>
      <div className="titre-section">
        <h2><Drapeau j={province} grand /> {t.baremes.titre(nom, saisie.annee)}</h2>
        <button type="button" className="sans-impression" onClick={() => window.print()}>{t.baremes.imprimer}</button>
      </div>
      <p className="texte">{t.baremes.intro}</p>
      <div className="defilant">
        <table className="bareme">
          <thead>
            <tr>
              <th scope="col">{t.baremes.de}</th>
              <th scope="col">{t.baremes.a}</th>
              <th scope="col">{t.baremes.impotDebut}</th>
              {TYPES.map((x) => <th key={x} scope="col">{t.types[x]}</th>)}
            </tr>
          </thead>
          <tbody>
            {paliers.map((p) => {
              const ici = revenu >= p.de && revenu < p.a;
              return (
                <tr key={p.de} className={ici ? "ici" : undefined}>
                  <th scope="row">
                    {dollars(p.de, langue)}
                    {ici && <span className="ici-etiquette">{t.baremes.ici}</span>}
                  </th>
                  <td>{p.a === Infinity ? t.baremes.etPlus : dollars(p.a, langue)}</td>
                  <td>{dollars(p.impot, langue)}</td>
                  {TYPES.map((x) => {
                    const v = p.taux[x];
                    return (
                      <td key={x} className="teinte" style={{ "--t": Math.min(1, Math.max(0, (v ?? 0) / 0.55)).toFixed(3) } as CSSProperties}>
                        {v === null ? <abbr title={t.npLong}>{t.np}</abbr> : pourcent(v, langue)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="notes">
        {paliers.some((p) => (p.taux.divDet ?? 0) < -1e-6 || (p.taux.divNonDet ?? 0) < -1e-6) && <li>{t.detail.negatif}</li>}
        {nonPublie && <li>{t.npLegende}</li>}
        {reductionAbsente && <li>{t.detail.nonPublie.reduction}</li>}
      </ul>
    </>
  );
}
