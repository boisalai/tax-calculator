# Impôt des particuliers au Canada

Un calculateur qui compare l'impôt sur le revenu dans les 13 provinces et territoires, pour 2026 et 2027. En français et en anglais.

**Utiliser le calculateur : <https://boisalai.github.io/tax-calculator/>**

Ce prototype ne constitue pas un avis fiscal ou juridique. Il donne une estimation pour une personne seule.

## Ce qu'il fait

- **Comparer** : l'impôt, le revenu après impôt, le taux moyen et les quatre taux marginaux de chaque province, côte à côte. On glisse le repère rouge pour changer le revenu.
- **Revenus par type** : salaire, intérêts, gains en capital, dividendes, déductions et cotisations salariales.
- **Détail** : chaque étape du calcul, au cent près, et l'effet d'un revenu de plus.
- **Barèmes** : tous les paliers combinés d'une province, à imprimer.
- **Courbes** : jusqu'à quatre provinces sur un même graphique.
- **Paramètres** : la liste de toutes les valeurs, avec leur source officielle.

Tout se passe dans le navigateur. Aucune donnée n'est envoyée.

## La règle des sources

Tous les paramètres et toutes les règles viennent de publications gouvernementales : lois, formulaires et pages des gouvernements. Rien n'est présumé.

- Chaque ligne du CSV donne le document et son adresse.
- Un test refuse la publication si une adresse n'est pas celle d'un site gouvernemental. La liste des domaines admis est dans `src/moteur/sources-officielles.ts`.
- Quand aucune source officielle ne donne une valeur, la case reste vide. Le site affiche alors « n. p. », pour « non publié », et n'applique pas la règle.
- Les tables de KPMG servent seulement de contrôle, dans `tests/controle-externe.test.ts`. Elles ne sont jamais une source.

## Mettre à jour les paramètres

Tout le calcul vient d'un seul fichier : [`public/parametres.csv`](public/parametres.csv).

### Pour soi, dans le navigateur

1. Ouvrir l'onglet **Paramètres** et télécharger le CSV.
2. Le modifier dans Excel, LibreOffice ou Numbers.
3. L'importer dans le même onglet. Le site vérifie le fichier et montre les écarts.

Le fichier reste dans le navigateur. Un bouton remet les valeurs du site.

### Pour tout le monde

1. Remplacer `public/parametres.csv` dans ce dépôt. Sur GitHub : ouvrir le dossier `public`, puis « Add file » et « Upload files ».
2. Une action GitHub vérifie le fichier, lance les tests et publie le site. Cela prend quelques minutes.
3. Si le fichier contient une erreur, le site en ligne ne change pas. L'onglet « Actions » dit quelle ligne corriger.

### Format du fichier

| Colonne | Contenu |
| --- | --- |
| `cle` | Nom du paramètre dans le calcul. Ne pas le changer. |
| `libelle`, `label` | Description en français et en anglais |
| `unite` | `%`, `$` ou `date` |
| `2026`, `2027`, … | Une colonne par année |
| `source` | Nom du document officiel |
| `url` | Son adresse. S'il y en a plusieurs, les séparer par une espace. |

- Le séparateur est le point-virgule. La décimale est une virgule ou un point.
- Un taux s'écrit en pourcentage : `5,05` pour 5,05 %.
- Pour une nouvelle année, ajouter une colonne dont le titre est l'année, comme `2028`. Le site l'affiche tout seul.
- Une case vide veut dire « non publié ». C'est permis pour les crédits pour dividendes, les réductions pour faible revenu et l'impôt minimum. Ailleurs, c'est une erreur.
- La ligne `miseAJour` donne la date de la dernière vérification.

## Travailler sur le code

Il faut Node.js 24.

```bash
npm install
npm run dev            # site local
npm test               # tous les tests
npm run verifier-csv   # vérifie seulement le CSV
npm run build          # construit le site dans dist/
```

Le site utilise React, TypeScript et Vite. Le calcul est dans `src/moteur`, sans dépendance à l'interface.

## Limites

Le calcul ne compte pas les crédits pour conjoint, enfants, âge, pension ou frais médicaux, ni les prestations. Au Québec, il ne compte pas la cotisation au Fonds des services de santé ni la prime d'assurance médicaments. L'onglet **Méthode** donne la liste complète, l'ordre du calcul et les cas où deux sources se contredisent.

## Crédits

- Code écrit avec l'aide de Claude (Anthropic).
- Drapeaux : Wikimedia Commons, domaine public.
- Police Archivo : licence SIL Open Font License 1.1.
