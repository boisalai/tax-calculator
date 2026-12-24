# CLAUDE.md — Impôt des particuliers au Canada

Site statique sur GitHub Pages. Il compare l'impôt des 13 provinces et territoires. Le README décrit l'usage et le format du CSV.

## Règle première : sources officielles seulement

- Tout paramètre et toute règle de calcul viennent d'une publication gouvernementale : loi, formulaire ou page officielle. Jamais d'une valeur présumée, extrapolée ou tirée d'un cabinet (KPMG, EY).
- Lire le document avant d'écrire la valeur. Mettre son nom et son adresse dans le CSV.
- Aucune source officielle ? Laisser la case vide. Le site affiche « non publié » et n'applique pas la règle.
- Deux sources officielles se contredisent ? Suivre la loi et l'expliquer dans l'onglet Méthode.
- `tests/controle-externe.test.ts` compare le résultat à KPMG. C'est un contrôle, pas une source. Un écart se vérifie dans les textes officiels avant de changer quoi que ce soit.

## Repères

- `public/parametres.csv` : la seule source des chiffres. Aucun taux ni seuil dans le code.
- `src/moteur/` : calcul pur, sans React. Une règle s'applique si ses clés existent dans le CSV. Aucun arrondi en cours de calcul.
- `src/moteur/paliers.ts` : cherche les seuils exacts où le taux combiné change.
- `src/interface/` : l'affichage. Tous les textes sont dans `textes.ts` et `Methode.tsx`, en français et en anglais.
- `tests/donnees/parametres-reference.csv` : copie figée du CSV pour les tests du calcul. Une mise à jour du CSV publié ne la change pas. On la remplace seulement si la structure du CSV change.
- `tests/fichier-publie.test.ts` : bloque la publication d'un CSV invalide ou d'une source non gouvernementale.

## Pièges

- `laws-lois.justice.gc.ca`, LégisQuébec et `yukon.ca` refusent les lectures automatiques. Le texte des lois fédérales se lit dans le dépôt officiel `justicecanada/laws-lois-xml`. Pour les autres, ouvrir la page dans un navigateur.
- Crédits pour dividendes : le CSV donne un pourcentage du montant imposable, donc majoré. Plusieurs lois l'expriment en fraction de la majoration.
- La page web des taux de 2026 de l'ARC donne des seuils périmés pour le Manitoba. Voir l'onglet Méthode.

## Conventions

- Français partout : code, commentaires, commits. Phrases courtes.
- Commits : `type(portée): description`.
- Avant de pousser : `npm test` et `npm run build`. Une poussée sur `main` publie le site.
- Aucune donnée réelle d'un contribuable.
