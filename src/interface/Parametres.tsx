import { useMemo, useRef, useState, type DragEvent } from "react";
import {
  comparerFichiers, dateMiseAJour, type FichierParametres, type Lecture, type LigneParametre, type Message,
} from "../moteur/parametres-csv";
import { telecharger } from "./Comparer";
import { date, dollars, pourcent } from "./format";
import type { Langue, Textes } from "./textes";

interface Props {
  t: Textes;
  langue: Langue;
  officiel: FichierParametres;
  texteOfficiel: string;
  actif: FichierParametres;
  perso: { nom: string; texte: string } | null;
  charger: (fichier: { nom: string; texte: string }) => Lecture;
  revenir: () => void;
}

/** Au-delà, les messages d'un même genre sont résumés. */
const MAX_MESSAGES = 8;

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function valeurLisible(l: LigneParametre, v: number | string | null, t: Textes, langue: Langue): string {
  if (v === null) return /\.(taux|seuil)\.\d+$/.test(l.cle) ? "" : t.npLong;
  if (typeof v === "string") return v;
  return l.unite === "%" ? pourcent(v / 100, langue, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 2 : 4) : dollars(v, langue, Number.isInteger(v) ? 0 : 2);
}

/** Dépôt GitHub déduit de l'adresse du site (compte.github.io/dépôt). */
function adresseDepot(): string | null {
  const compte = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1];
  const depot = location.pathname.split("/")[1];
  return compte && depot ? `https://github.com/${compte}/${depot}` : null;
}

export function Parametres({ t, langue, officiel, texteOfficiel, actif, perso, charger, revenir }: Props) {
  const p = t.parametres;
  const champ = useRef<HTMLInputElement>(null);
  const [resultat, setResultat] = useState<{ nom: string; lecture: Lecture } | null>(null);
  const [survol, setSurvol] = useState(false);
  const [recherche, setRecherche] = useState("");

  const lire = async (fichier: File | undefined) => {
    if (!fichier) return;
    const octets = await fichier.arrayBuffer();
    let texte: string;
    try {
      texte = new TextDecoder("utf-8", { fatal: true }).decode(octets);
    } catch {
      // Excel pour Windows enregistre parfois en Windows-1252.
      texte = new TextDecoder("windows-1252").decode(octets);
    }
    setResultat({ nom: fichier.name, lecture: charger({ nom: fichier.name, texte }) });
  };
  const deposer = (e: DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    void lire(e.dataTransfer.files[0]);
  };

  const ecarts = useMemo(() => (perso ? comparerFichiers(officiel, actif) : []), [perso, officiel, actif]);
  const parCle = useMemo(() => new Map(actif.lignes.map((l) => [l.cle, l])), [actif]);
  const mots = sansAccents(recherche).split(/\s+/).filter(Boolean);
  const visibles = actif.lignes.filter((l) => {
    if (l.unite === "date") return false;
    const texte = sansAccents(`${l.cle} ${l.libelle} ${l.label} ${l.source}`);
    return mots.every((m) => texte.includes(m));
  });
  const maj = dateMiseAJour(officiel, officiel.annees[0]!);
  const depot = adresseDepot();
  const messages = resultat?.lecture.messages ?? [];
  const erreurs = messages.filter((m) => m.gravite === "erreur");
  const avertissements = messages.filter((m) => m.gravite === "avertissement");

  return (
    <>
      <h2>{p.titre}</h2>
      <p className="texte">{p.intro}</p>
      <div
        className={survol ? "depot depot-survol" : "depot"}
        onDragOver={(e) => {
          e.preventDefault();
          setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={deposer}
      >
        <p><strong>{perso ? p.perso(perso.nom) : p.officiel(maj ? date(maj, langue) : "?")}</strong></p>
        <div className="actions">
          <button type="button" className="principal" onClick={() => champ.current?.click()}>{p.importer}</button>
          <button type="button" onClick={() => telecharger(perso?.nom ?? "parametres.csv", perso?.texte ?? texteOfficiel)}>{p.telecharger}</button>
          {perso && (
            <button
              type="button"
              onClick={() => {
                revenir();
                setResultat(null);
              }}
            >
              {p.revenir}
            </button>
          )}
          <input
            ref={champ}
            type="file"
            accept=".csv,.txt,text/csv"
            hidden
            onChange={(e) => {
              void lire(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        <p className="aide">{p.deposer} {p.prive}</p>
      </div>

      {resultat && (
        <section className="resultat" aria-live="polite">
          <h3>{resultat.nom}</h3>
          {erreurs.length > 0 ? (
            <>
              <p className="avis avis-erreur">{p.refuse}</p>
              <Messages messages={erreurs} t={t} />
            </>
          ) : (
            <p>{p.accepte} {p.ecarts(ecarts.length)}</p>
          )}
          {avertissements.length > 0 && (
            <>
              <h4>{p.avertissements}</h4>
              <Messages messages={avertissements} t={t} />
            </>
          )}
        </section>
      )}

      {ecarts.length > 0 && (
        <div className="defilant">
          <table className="bareme liste-parametres">
            <thead>
              <tr>
                <th scope="col">{p.parametre}</th>
                <th scope="col">{t.annee}</th>
                <th scope="col">{p.site}</th>
                <th scope="col">{p.votre}</th>
              </tr>
            </thead>
            <tbody>
              {ecarts.map((e) => {
                const l = parCle.get(e.cle)!;
                return (
                  <tr key={e.cle + e.annee}>
                    <th scope="row">{langue === "fr" ? l.libelle : l.label}<code>{l.cle}</code></th>
                    <td>{e.annee}</td>
                    <td>{valeurLisible(l, e.avant, t, langue)}</td>
                    <td><strong>{valeurLisible(l, e.apres, t, langue)}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2>{p.pourTous}</h2>
      <ol className="texte">
        {p.etapes.map((e) => <li key={e}>{e}</li>)}
      </ol>
      {depot && <p><a href={depot}>{p.depot}</a></p>}

      <h2>{p.liste}</h2>
      <div className="champ champ-recherche">
        <label htmlFor="recherche">{p.chercher}</label>
        <div className="champ-boite">
          <input id="recherche" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </div>
        <small role="status">{visibles.length === 0 ? p.aucun : p.compte(visibles.length)}</small>
      </div>
      {visibles.length > 0 && (
        <div className="defilant">
          <table className="bareme liste-parametres">
            <thead>
              <tr>
                <th scope="col">{p.parametre}</th>
                {actif.annees.map((a) => <th key={a} scope="col">{a}</th>)}
                <th scope="col">{p.source}</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((l) => (
                <tr key={l.cle}>
                  <th scope="row">{langue === "fr" ? l.libelle : l.label}<code>{l.cle}</code></th>
                  {actif.annees.map((a) => <td key={a}>{valeurLisible(l, l.valeurs[a] ?? null, t, langue)}</td>)}
                  <td className="source">
                    {l.source}{" "}
                    {l.urls.map((u, i) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer">
                        {p.lien}{l.urls.length > 1 ? ` ${i + 1}` : ""}
                      </a>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Messages({ messages, t }: { messages: Message[]; t: Textes }) {
  const groupes = new Map<string, Message[]>();
  for (const m of messages) groupes.set(m.code, [...(groupes.get(m.code) ?? []), m]);
  return (
    <ul className="messages">
      {[...groupes].map(([code, liste]) => (
        <li key={code}>
          {t.codes[code as Message["code"]]}
          {liste.some((m) => m.cle || m.ligne || m.annee) && (
            <ul>
              {liste.slice(0, MAX_MESSAGES).map((m, i) => (
                <li key={i}>
                  {m.cle && <code>{m.cle}</code>}{" "}
                  {[m.annee, m.ligne && `${t.parametres.ligne} ${m.ligne}`, m.valeur && `« ${m.valeur} »`].filter(Boolean).join(", ")}
                </li>
              ))}
              {liste.length > MAX_MESSAGES && <li>{t.parametres.autresMessages(liste.length - MAX_MESSAGES)}</li>}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
