import { useMemo, useState } from "react";
import { construireBareme, type Bareme } from "../moteur/bareme";
import { calculer, impotAdditionnel, type Options, type Resultat, type Revenus, type TypeRevenu } from "../moteur/calcul";
import { NOMS } from "../moteur/juridictions";
import type { FichierParametres } from "../moteur/parametres-csv";
import { ChampMontant } from "./ChampMontant";
import { Drapeau } from "./Drapeau";
import { dollars, pourcent } from "./format";
import type { Langue, Textes } from "./textes";

interface Props {
  t: Textes;
  langue: Langue;
  x: Resultat;
  bareme: Bareme;
  fichier: FichierParametres;
  revenus: Revenus;
  options: Options;
  voirBareme: () => void;
}

type Poste = [etiquette: string, montant: number];

export function Detail({ t, langue, x, bareme, fichier, revenus, options, voirBareme }: Props) {
  const d = t.detail;
  const [plus, setPlus] = useState(1_000);
  const j = x.juridiction;
  const cents = (v: number) => dollars(v, langue, 2);
  const { federal: f, provincial: p, cotisations: c, imr } = x;

  const additionnels = (["emploi", "autres", "gains", "divDet", "divNonDet"] as TypeRevenu[])
    .filter((type) => type !== "emploi" || options.cotisations)
    .map((type) => {
      const avant = calculer(j, bareme, revenus, options);
      const apres = calculer(j, bareme, { ...revenus, [type]: revenus[type] + plus }, options);
      return { type, impot: avant.complet && apres.complet ? impotAdditionnel(j, bareme, revenus, options, type, plus) : null };
    });
  const annees = useMemo(
    () => fichier.annees.map((annee) => ({ annee, r: calculer(j, construireBareme(fichier, annee), revenus, options) })),
    [fichier, j, revenus, options],
  );
  const imrVisible = imr !== null && imr.total > 0.5;
  const avis = x.nonPublie.filter((r) => r !== "imrProvincial" || imrVisible);

  return (
    <div className="detail">
      {avis.map((r) => (
        <p key={r} className="avis">{d.nonPublie[r]}</p>
      ))}
      {imrVisible && (
        <div className="avis avis-imr">
          <strong>{d.imrTitre}</strong>
          <p>{d.imr(cents(imr.total))}</p>
        </div>
      )}
      {x.complet && (
        <div className="detail-calculs">
          <Bloc
            titre={d.federal}
            drapeau="ca"
            cents={cents}
            revenu={[d.revenuImposable, f.revenuImposable]}
            inutilises={d.inutilises}
            total={f.impot}
            postes={[
              [d.tranches, f.impotTranches],
              [d.base, -f.creditBase],
              [d.emploi, -f.creditEmploi],
              [d.dividendes, -f.creditDividendes],
              [d.abattement, -f.abattement],
            ]}
          />
          <Bloc
            titre={d.provincial}
            drapeau={j}
            cents={cents}
            revenu={[d.revenuImposable, p.revenuImposable]}
            inutilises={d.inutilises}
            total={p.impot}
            postes={[
              [d.tranches, p.impotTranches],
              [d.base, -p.creditBase],
              [d.emploi, -p.creditEmploi],
              [d.surtaxe, p.surtaxe],
              [d.dividendes, -p.creditDividendes],
              [d.reduction, -p.reduction],
              [d.primeSante, p.primeSante],
            ]}
          />
          <table className="calcul">
            <caption>{d.total}</caption>
            <tbody>
              <tr className="calcul-total"><th scope="row">{d.total}</th><td>{cents(x.impot)}</td></tr>
              {c.total > 0 && (
                <>
                  <tr><th scope="row">{j === "qc" ? d.pension.rrq : d.pension.rpc}</th><td>{cents(c.pensionBase + c.pensionSuppl)}</td></tr>
                  <tr><th scope="row">{d.ae}</th><td>{cents(c.ae)}</td></tr>
                  {c.rqap > 0 && <tr><th scope="row">{d.rqap}</th><td>{cents(c.rqap)}</td></tr>}
                </>
              )}
              <tr className="calcul-total"><th scope="row">{c.total > 0 ? d.apresImpot : t.colonnes.apresImpot}</th><td>{cents(x.apresImpot)}</td></tr>
            </tbody>
          </table>
        </div>
      )}
      <div className="detail-suite">
        {x.complet && (
        <section>
          <h3>{d.additionnel}</h3>
          <ChampMontant etiquette={d.montantAdditionnel} valeur={plus} langue={langue} onChange={setPlus} />
          <table className="calcul">
            <thead>
              <tr>
                <th scope="col">{d.typeRevenu}</th>
                <th scope="col">{options.cotisations ? d.impotEtCotisationsDePlus : d.impotDePlus}</th>
                <th scope="col">{d.part}</th>
              </tr>
            </thead>
            <tbody>
              {additionnels.map(({ type, impot }) => (
                <tr key={type}>
                  <th scope="row">{t.types[type]}</th>
                  <td>{impot === null ? t.npLong : cents(impot)}</td>
                  <td>{impot === null || plus <= 0 ? "" : pourcent(impot / plus, langue, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {additionnels.some((a) => a.impot !== null && a.impot < -0.005) && <p className="aide">{d.negatif}</p>}
        </section>
        )}
        <section>
          <h3>{d.annees}</h3>
          <table className="calcul">
            <tbody>
              {annees.map(({ annee, r }) => (
                <tr key={annee}>
                  <th scope="row">{annee}</th>
                  <td>{r.complet ? cents(r.impot) : t.npLong}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={voirBareme}>{d.voirBareme}</button>
          <span className="invisible">{NOMS[j][langue]}</span>
        </section>
      </div>
    </div>
  );
}

function Bloc({ titre, drapeau, revenu, postes, total, inutilises, cents }: {
  titre: string;
  drapeau: Parameters<typeof Drapeau>[0]["j"];
  revenu: Poste;
  postes: Poste[];
  total: number;
  inutilises: string;
  cents: (v: number) => string;
}) {
  // Un crédit ne peut pas rendre l'impôt négatif : l'écart est la part perdue.
  const ecart = total - postes.reduce((s, [, v]) => s + v, 0);
  const lignes: Poste[] = [...postes, [inutilises, ecart]];
  return (
    <table className="calcul">
      <caption><Drapeau j={drapeau} /> {titre}</caption>
      <tbody>
        <tr className="calcul-revenu"><th scope="row">{revenu[0]}</th><td>{cents(revenu[1])}</td></tr>
        {lignes.map(([nom, v], i) => (i === 0 || Math.abs(v) >= 0.005) && <tr key={nom}><th scope="row">{nom}</th><td>{cents(v)}</td></tr>)}
        <tr className="calcul-total"><th scope="row">{titre}</th><td>{cents(total)}</td></tr>
      </tbody>
    </table>
  );
}
