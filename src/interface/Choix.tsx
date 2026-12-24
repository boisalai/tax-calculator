import { useId } from "react";
import type { Textes } from "./textes";

/** Choix exclusif, en boutons radio. */
export function Choix<V extends string>({ nom, valeur, options, onChange }: {
  nom: string;
  valeur: V;
  options: [V, string][];
  onChange: (v: V) => void;
}) {
  const groupe = useId();
  return (
    <fieldset className="choix">
      <legend>{nom}</legend>
      <div>
        {options.map(([v, texte]) => (
          <label key={v}>
            <input type="radio" name={groupe} checked={v === valeur} onChange={() => onChange(v)} />
            <span>{texte}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Annees({ t, annees, annee, onChange }: { t: Textes; annees: string[]; annee: string; onChange: (a: string) => void }) {
  return <Choix nom={t.annee} valeur={annee} options={annees.map((a) => [a, a])} onChange={onChange} />;
}
