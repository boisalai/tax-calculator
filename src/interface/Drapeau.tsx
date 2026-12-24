import type { Juridiction } from "../moteur/juridictions";

/** Décoratif : le nom de la province est toujours écrit à côté. */
export function Drapeau({ j, grand }: { j: Juridiction | "ca"; grand?: boolean }) {
  return <img className={grand ? "drapeau drapeau-grand" : "drapeau"} src={`${import.meta.env.BASE_URL}drapeaux/${j}.svg`} alt="" />;
}
