import { useId, useState } from "react";
import { lireNombre } from "../moteur/parametres-csv";
import { MAXIMUM } from "./etat";
import { nombre } from "./format";
import type { Langue } from "./textes";

interface Props {
  etiquette: string;
  aide?: string;
  valeur: number;
  langue: Langue;
  grand?: boolean;
  onChange: (v: number) => void;
}

/** Champ en dollars. Accepte « 85000 », « 85 000 », « 85,000 » ou « 85 000,50 ». */
export function ChampMontant({ etiquette, aide, valeur, langue, grand, onChange }: Props) {
  const id = useId();
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const lire = (texte: string): number | null => {
    if (texte.trim() === "") return 0;
    const milliers = /^\s*\d{1,3}(,\d{3})+\s*\$?\s*$/.test(texte);
    const v = lireNombre(milliers ? texte.replace(/,/g, "") : texte);
    return v !== null && v >= 0 && v <= MAXIMUM ? v : null;
  };
  const invalide = brouillon !== null && lire(brouillon) === null;
  return (
    <div className={grand ? "champ champ-grand" : "champ"}>
      <label htmlFor={id}>{etiquette}</label>
      <div className="champ-boite">
        {langue === "en" && <span aria-hidden="true">$</span>}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={brouillon ?? nombre(valeur, langue, 2)}
          aria-invalid={invalide}
          aria-describedby={aide ? `${id}-aide` : undefined}
          onFocus={(e) => {
            setBrouillon(valeur === 0 ? "" : nombre(valeur, langue, 2));
            const champ = e.currentTarget;
            requestAnimationFrame(() => champ.select());
          }}
          onChange={(e) => {
            setBrouillon(e.target.value);
            const v = lire(e.target.value);
            if (v !== null) onChange(v);
          }}
          onBlur={() => setBrouillon(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        {langue === "fr" && <span aria-hidden="true">$</span>}
      </div>
      {aide && <small id={`${id}-aide`}>{aide}</small>}
    </div>
  );
}
