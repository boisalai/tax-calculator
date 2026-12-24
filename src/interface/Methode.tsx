import type { ReactNode } from "react";
import type { FichierParametres } from "../moteur/parametres-csv";
import type { Langue } from "./textes";

const ARC = "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jan/t4127-jan-payroll-deductions-formulas-computer-programs.html";
const INDEX = "https://www.canada.ca/en/revenue-agency/services/tax/individuals/frequently-asked-questions-individuals/adjustment-personal-income-tax-benefit-amounts.html";
const LIR = "https://laws-lois.justice.gc.ca/fra/lois/I-3.3/";
const LIR_XML = "https://github.com/justicecanada/laws-lois-xml";
const TP = "https://www.revenuquebec.ca/documents/fr/formulaires/tp/TP-1015.F%282027-01%29.pdf";
const MFQ = "https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTFR_RegimeImpot2027.pdf";
const TAUX = "https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html";
const MB = "https://web2.gov.mb.ca/laws/statutes/ccsm/i010.php";
const T3 = "https://www.canada.ca/content/dam/cra-arc/formspubs/pbg/t3sch11/t3sch11-26e.pdf";

const A = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;

export function Methode({ langue, fichier }: { langue: Langue; fichier: FichierParametres }) {
  const manquants = fichier.lignes
    .map((l) => ({
      l,
      annees: fichier.annees.filter((a) => l.valeurs[a] == null && !/\.(taux|seuil)\.\d+$/.test(l.cle) && l.unite !== "date"),
    }))
    .filter((x) => x.annees.length > 0);
  const liste = (
    <ul>
      {manquants.map(({ l, annees }) => <li key={l.cle}>{langue === "fr" ? l.libelle : l.label} ({annees.join(langue === "fr" ? " et " : " and ")})</li>)}
    </ul>
  );
  return (
    <article className="texte methode">
      {langue === "fr" ? (
        <>
          <h2>Pour qui le calcul est fait</h2>
          <p>Une personne seule, sans enfant, qui réside toute l'année dans la même province. Le calcul applique le montant personnel de base, le crédit pour dividendes, les surtaxes, les réductions pour faible revenu et, sur demande, les cotisations salariales.</p>
          <p>Le mode « Revenu imposable » part d'un revenu ordinaire déjà net de déductions. Le mode « Revenus par type » part des montants reçus.</p>

          <h2>D'où viennent les chiffres</h2>
          <p>Chaque valeur vient d'une loi, d'un formulaire ou d'une page d'un gouvernement. L'onglet Paramètres donne le document et l'adresse, ligne par ligne. Aucun chiffre ne vient d'un cabinet privé. Aucun chiffre n'est estimé.</p>
          <ul>
            <li>Tranches, montants de base, surtaxe, cotisations : <A href={ARC}>guide T4127 de l'Agence du revenu du Canada (ARC)</A> et <A href={INDEX}>montants indexés de l'ARC</A>.</li>
            <li>Gains en capital, dividendes, impôt minimum : <A href={LIR}>Loi de l'impôt sur le revenu</A>, articles 38, 82, 121 et 127.5 à 127.55. Le texte a été lu dans le <A href={LIR_XML}>dépôt de données ouvertes de Justice Canada</A>.</li>
            <li>Québec : <A href={TP}>formules TP-1015.F de Revenu Québec</A> et <A href={MFQ}>paramètres publiés par Finances Québec</A>.</li>
            <li>Crédits pour dividendes des provinces : feuilles de travail de l'ARC pour 2025, formulaires T3 de l'ARC pour 2026 (<A href={T3}>exemple</A>) et loi de chaque province.</li>
          </ul>

          <h2>Ce qui n'est pas publié</h2>
          <p>Quand aucune source officielle trouvée ne donne une valeur, la case reste vide et la règle n'est pas appliquée. Le tableau affiche alors « n. p. » ou un astérisque. Voici ces valeurs :</p>
          {liste}

          <h2>L'ordre du calcul</h2>
          <ol>
            <li>On additionne les revenus : la moitié des gains en capital, les dividendes déterminés majorés de 38 % et les autres dividendes majorés de 15 %.</li>
            <li>On retire les déductions et la part supplémentaire des cotisations au RPC ou au RRQ. Le Québec retire aussi la déduction pour travailleur.</li>
            <li>On applique les tranches, puis on soustrait les crédits. Un crédit ne peut pas rendre l'impôt négatif.</li>
            <li>En Ontario, la surtaxe se calcule avant le crédit pour dividendes.</li>
            <li>Au Québec, l'impôt fédéral baisse de 16,5 % : c'est l'abattement.</li>
            <li>Le taux marginal est l'impôt sur le prochain cent gagné. Il n'est pas arrondi.</li>
          </ol>

          <h2>Quand deux sources se contredisent</h2>
          <ul>
            <li><strong>Manitoba.</strong> La <A href={TAUX}>page des taux de 2026 de l'ARC</A> donne des seuils de 47 564 $ et 101 200 $. La <A href={MB}>loi du Manitoba</A>, au paragraphe 4.1(2), dit 47 000 $ et 100 000 $ depuis 2024. Le T4127 et le formulaire T3MB de 2026 aussi. Le calculateur suit la loi.</li>
            <li><strong>Île-du-Prince-Édouard.</strong> Des tableaux privés donnent un seuil de 142 250 $. L'ARC publie 142 520 $ dans trois documents. Le calculateur suit l'ARC.</li>
          </ul>

          <h2>L'impôt minimum de remplacement</h2>
          <p>C'est un second calcul, qui compte les gains en capital en entier et ignore le crédit pour dividendes. Si son résultat dépasse l'impôt ordinaire, la différence s'ajoute. Le calculateur l'estime à part et ne l'inclut jamais dans le total. Il ne connaît pas vos reports ni vos déductions particulières.</p>

          <h2>Ce qui n'est pas compté</h2>
          <ul>
            <li>Au Québec : la cotisation au Fonds des services de santé et la prime d'assurance médicaments.</li>
            <li>La taxe sur la paie des Territoires du Nord-Ouest et du Nunavut.</li>
            <li>Les crédits pour conjoint, enfants, âge, pension, handicap, études, dons ou frais médicaux.</li>
            <li>Les prestations et crédits remboursables, comme l'Allocation canadienne pour enfants.</li>
            <li>L'impôt sur le revenu fractionné et l'exonération cumulative des gains en capital.</li>
            <li>Les travailleurs autonomes, qui paient aussi la part de l'employeur au RPC ou au RRQ.</li>
          </ul>

          <h2>Les contrôles</h2>
          <ul>
            <li>Les 104 constantes que l'ARC publie avec ses tables de 2026 et 2027 sont retrouvées par le calcul.</li>
            <li>Les tranches de 2026 ont été comparées à trois documents de l'ARC.</li>
            <li>Les 52 taux marginaux maximums de 2026 concordent à 0,01 point près avec ceux de KPMG. Ce tiers sert de contrôle, jamais de source.</li>
          </ul>
        </>
      ) : (
        <>
          <h2>Who the calculation is for</h2>
          <p>A single person with no children who lives in the same province all year. It applies the basic personal amount, the dividend tax credit, surtaxes, low-income reductions and, if you ask for them, payroll contributions.</p>
          <p>“Taxable income” starts from ordinary income, net of deductions. “Income by type” starts from the amounts you received.</p>

          <h2>Where the numbers come from</h2>
          <p>Every value comes from a government statute, form or web page. The Parameters tab gives the document and its address, row by row. No number comes from a private firm. No number is estimated.</p>
          <ul>
            <li>Brackets, basic amounts, surtax, contributions: <A href={ARC}>Canada Revenue Agency (CRA) guide T4127</A> and <A href={INDEX}>CRA indexed amounts</A>.</li>
            <li>Capital gains, dividends, minimum tax: <A href={LIR.replace("fra/lois", "eng/acts")}>Income Tax Act</A>, sections 38, 82, 121 and 127.5 to 127.55. The text was read in the <A href={LIR_XML}>Justice Canada open data repository</A>.</li>
            <li>Quebec: <A href={TP}>Revenu Québec formulas TP-1015.F</A> and <A href={MFQ}>parameters published by Finances Québec</A>.</li>
            <li>Provincial dividend credits: CRA worksheets for 2025, CRA T3 forms for 2026 (<A href={T3}>example</A>) and each province's statute.</li>
          </ul>

          <h2>What is not published</h2>
          <p>When no official source found gives a value, the cell stays empty and the rule is not applied. The table then shows “n.p.” or an asterisk. These are the values:</p>
          {liste}

          <h2>Order of calculation</h2>
          <ol>
            <li>Add up income: half of capital gains, eligible dividends grossed up by 38% and other dividends grossed up by 15%.</li>
            <li>Subtract deductions and the enhanced part of CPP or QPP contributions. Quebec also subtracts the deduction for workers.</li>
            <li>Apply the brackets, then subtract the credits. A credit cannot make the tax negative.</li>
            <li>In Ontario, the surtax is calculated before the dividend tax credit.</li>
            <li>In Quebec, federal tax drops by 16.5%: this is the abatement.</li>
            <li>The marginal rate is the tax on the next cent earned. It is not rounded.</li>
          </ol>

          <h2>When two sources disagree</h2>
          <ul>
            <li><strong>Manitoba.</strong> The <A href={TAUX}>CRA page of 2026 rates</A> gives thresholds of $47,564 and $101,200. The <A href={MB}>Manitoba statute</A>, in subsection 4.1(2), says $47,000 and $100,000 since 2024. So do the T4127 and the 2026 form T3MB. The calculator follows the statute.</li>
            <li><strong>Prince Edward Island.</strong> Some private tables give a threshold of $142,250. The CRA publishes $142,520 in three documents. The calculator follows the CRA.</li>
          </ul>

          <h2>Alternative minimum tax</h2>
          <p>This is a second calculation that counts capital gains in full and ignores the dividend tax credit. If its result exceeds the ordinary tax, the difference is added. The calculator estimates it separately and never includes it in the total. It does not know your carryovers or special deductions.</p>

          <h2>What is not counted</h2>
          <ul>
            <li>In Quebec: the health services fund contribution and the prescription drug insurance premium.</li>
            <li>The payroll tax of the Northwest Territories and Nunavut.</li>
            <li>Credits for a spouse, children, age, pension, disability, studies, donations or medical expenses.</li>
            <li>Benefits and refundable credits, such as the Canada Child Benefit.</li>
            <li>Tax on split income and the lifetime capital gains exemption.</li>
            <li>Self-employed workers, who also pay the employer's share of CPP or QPP.</li>
          </ul>

          <h2>Checks</h2>
          <ul>
            <li>The calculation reproduces all 104 constants the CRA publishes with its 2026 and 2027 tables.</li>
            <li>The 2026 brackets were compared with three CRA documents.</li>
            <li>The 52 top marginal rates for 2026 match KPMG's within 0.01 point. This third party is a check, never a source.</li>
          </ul>
        </>
      )}
    </article>
  );
}
