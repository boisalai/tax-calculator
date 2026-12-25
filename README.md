# Personal income tax in Canada

A calculator that compares income tax across the 13 provinces and territories, for 2026 and 2027. In French and in English.

**Use the calculator: <https://boisalai.github.io/tax-calculator/>**

This prototype is not tax or legal advice. It gives an estimate for a single person.

## What it does

- **Compare**: the tax, after-tax income, average rate and four marginal rates of each province, side by side. Drag the red marker to change the income.
- **Income by type**: salary, interest, capital gains, dividends, deductions and payroll contributions.
- **Details**: every step of the calculation, to the cent, and the effect of extra income.
- **Brackets**: all the combined brackets of a province, ready to print.
- **Curves**: up to four provinces on the same chart.
- **Parameters**: the list of all values, with their official source.

Everything runs in the browser. No data is sent anywhere.

## The source rule

All parameters and all rules come from government publications: laws, forms and government web pages. Nothing is assumed.

- Each row of the CSV gives the document and its address.
- A test blocks publication if an address is not that of a government site. The list of accepted domains is in `src/moteur/sources-officielles.ts`.
- When no official source gives a value, the cell stays empty. The site then shows "n.p.", for "not published", and does not apply the rule.
- The KPMG tables are only used as a check, in `tests/controle-externe.test.ts`. They are never a source.

## Updating the parameters

The whole calculation comes from a single file: [`public/parametres.csv`](public/parametres.csv).

### For yourself, in the browser

1. Open the **Parameters** tab and download the CSV.
2. Edit it in Excel, LibreOffice or Numbers.
3. Import it in the same tab. The site checks the file and shows the differences.

The file stays in the browser. A button restores the site's values.

### For everyone

1. Replace `public/parametres.csv` in this repository. On GitHub: open the `public` folder, then "Add file" and "Upload files".
2. A GitHub action checks the file, runs the tests and publishes the site. This takes a few minutes.
3. If the file contains an error, the live site does not change. The "Actions" tab says which line to fix.

### File format

The column names are in French. Do not translate them.

| Column | Content |
| --- | --- |
| `cle` | Name of the parameter in the calculation. Do not change it. |
| `libelle`, `label` | Description in French and in English |
| `unite` | Unit: `%`, `$` or `date` |
| `2026`, `2027`, … | One column per year |
| `source` | Name of the official document |
| `url` | Its address. If there are several, separate them with a space. |

- The separator is the semicolon. The decimal mark is a comma or a point.
- A rate is written as a percentage: `5.05` for 5.05%.
- For a new year, add a column whose title is the year, such as `2028`. The site displays it automatically.
- An empty cell means "not published". This is allowed for dividend tax credits, low-income reductions and the minimum tax. Anywhere else, it is an error.
- The `miseAJour` row gives the date of the last check.

## Working on the code

Node.js 24 is required.

```bash
npm install
npm run dev            # local site
npm test               # all tests
npm run verifier-csv   # checks the CSV only
npm run build          # builds the site in dist/
```

The site uses React, TypeScript and Vite. The calculation is in `src/moteur`, with no dependency on the interface. The code and comments are in French.

## Limitations

The calculation does not count the credits for a spouse, children, age, pension or medical expenses, nor any benefits. In Quebec, it does not count the health services fund contribution or the prescription drug insurance premium. The **Method** tab gives the full list, the order of the calculation and the cases where two sources contradict each other.

## How it was made

This project was built with Claude Opus 5.6, using a single prompt and one follow-up message, quoted here as written:

> Créer une application web hébergé comme github page présentant une application comme https://www.eytaxcalculators.com/en/2026-personal-tax-calculator.html mais en beaucoup mieux pour les fiscalites canadiens. Ajoutes les drapeaux des provinces. Possibilitéde mettre à jour le calculateur via un fichier csv.

> Surtout, les paramètres et les règles de calculs doivent provenir de sources officielles, jamais présumés.

## Credits

- Code written with the help of Claude (Anthropic).
- Flags: Wikimedia Commons, public domain.
- Archivo font: SIL Open Font License 1.1.
