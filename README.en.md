# E-Rechnung Viewer

[![CI](https://github.com/siba-dev/erechnung/actions/workflows/ci.yml/badge.svg)](https://github.com/siba-dev/erechnung/actions/workflows/ci.yml)

[Deutsch](README.md) · **English**

Displays electronic invoices in the German XRechnung format in a readable way – like a regular
invoice, with lines, amounts and payment details. The invoice never leaves your computer: it is read
directly in the browser and not uploaded anywhere. The page loads nothing from third-party servers and
sets no cookies; only the chosen language and theme are stored in the browser.

## Usage

**Online:** open <https://siba-dev.github.io/erechnung/> and drag the invoice (`.xml`) into the window
or choose it via the folder icon.

**Offline:** download `erechnung.html` from
[Releases](https://github.com/siba-dev/erechnung/releases/latest) and open it in the browser by
double-click. No installation needed; the file also works without internet.

### What the viewer does

- reads XRechnung in both syntaxes (UBL and UN/CEFACT CII), versions 1.2 to 3.0, preview for 4.0
- shows seller, buyer, lines, taxes, totals and payment information
- copies IBAN and payment reference with one click
- opens or saves embedded attachments (e.g. PDF)
- prints or saves as PDF via the print button
- "All data" lists every field of the invoice with its number (BT/BG) from the standard
- user interface in German or English, light or dark mode (switch at the top right)

### What it does not do

The viewer does not check whether an invoice is formally valid (no Schematron validation). ZUGFeRD
PDFs with embedded XML are not opened directly; the XML file has to be extracted from the PDF first.

## Development

Requirement: Node.js 24 (e.g. via [mise](https://mise.jdx.dev/), see `mise.toml`).

```sh
npm install
npm run dev        # development: http://localhost:5173/erechnung.html, reloads on changes
npm run build      # produces dist/erechnung.html (a single file, ~140 KB, open by double-click)
npm run check      # type check with tsc (src/ and test/; Vite itself does not check types)
npm test           # own parsers against the KoSIT stylesheets, over all test invoices in spec/
npm run test:fuzz  # the same with randomly modified test invoices (count as argument, default 3000)
```

### Structure

| Part | Content |
|---|---|
| `src/xr/ubl.ts`, `src/xr/cii.ts` | own parsers: UBL or CII → common XRechnung data model (fields BT-1 … BT-165, groups BG-1 … BG-32, extension BG-DEX) |
| `src/xr/dom.ts` | path lookup, date conversion, building the model |
| `src/erechnung.html` | page skeleton and styling (CSS) |
| `src/viewer.ts` | file selection and rendering of the model |
| `spec/` | original KoSIT packages: XSD, validation rules, visualization, test suites, pre-release 4.0 |
| `test/` | comparison with the KoSIT stylesheets (run there with `@tradik/xslt3`, test only) |

The parsers reproduce the mapping of the official KoSIT stylesheets (`spec/…-visualization-…/xsl/`,
XRechnung 3.0.2). The test checks that the model matches for every test invoice field by field and
in the same order. Deliberate deviations from KoSIT exist only here:

- invalid calendar days (e.g. 30 Feb): KoSIT aborts, the viewer shows a hint text;
- sub-lines in UBL credit notes: read as in invoices (the KoSIT stylesheet mixes the values of all
  lines there).

The only KoSIT content used at runtime are the field labels (`l10n/de.xml`, `l10n/en.xml`) for "All data".

### Large invoices

The first 200 lines appear immediately, the rest is added in batches; "All data" is built only when
expanded. Reference values (Chromium): 1,000 lines 0.6 s, 5,000 lines 2.7 s to the first view,
20,000 lines (30 MB) 5.2 s.

### New KoSIT version

Put the new packages into `spec/` and run `npm test`. Differences show where the parsers need
adjusting; then raise `SUPPORTED_VERSION` in `src/xr/index.ts`.

Code and comments are in English. The user interface is available in German and English (texts in
`src/viewer.ts`, `de`/`en`; `npm run check` reports missing English texts). Language and light/dark
mode (initially following the system) can be switched at the top right and are stored in the browser.

### Release

A tag `v*` (e.g. `git tag v1.0.0 && git push origin v1.0.0`) runs `.github/workflows/release.yml`:
type check, tests and build, then a GitHub release with `erechnung.html` and deployment to
GitHub Pages. Needed once: choose "GitHub Actions" as source under *Settings → Pages*.

## License

[MIT](LICENSE)
