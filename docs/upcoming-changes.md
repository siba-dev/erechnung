# Upcoming XRechnung changes

Notes on KoSIT/XStandards Einkauf announcements that affect `spec/` but are not yet imported (imported items are marked).
Checked on 2026-12-07.

## Visualization hotfix v2026-12-03 (published 2026-12-04) - imported

- Source: <https://xeinkauf.de/aktuelles/xrechnung/hotfix-xrechnung-visualisierung/>
- Release: <https://projekte.kosit.org/xrechnung/xrechnung-visualization/-/releases/v2026-12-03>
  (work items [188](https://projekte.kosit.org/xrechnung/xrechnung-visualization/-/work_items/188),
  [189](https://projekte.kosit.org/xrechnung/xrechnung-visualization/-/work_items/189))
- Security fix in the KoSIT XSL visualization:
  - PDF (Apache FOP): the file name of BT-125 "Attached document" could be used to run JavaScript.
  - HTML: cross-site scripting when clicking the BT-124 "External document location" link.
- Impact on this app: low. The app only loads the l10n files (`xsl/l10n/{de,en}.xml`) from the
  visualization package and renders invoices with its own code. BT-124 is only linked when it starts
  with `http://` or `https://` (`src/viewer.ts`), and the PDF export does not use Apache FOP.
- Status: **imported on 2026-12-07** as `spec/xrechnung-3.0.2-visualization-2026-12-03`; the
  `2026-10-13` folder was removed. `src/viewer.ts` picks up the new folder through its glob.
- l10n comparison (`xsl/l10n`, old vs. new): no content differences, only line endings differ.
  The other changes in the package are the fixes in `xsl/functions.xsl`, `xsl/xrechnung-html.xsl` and
  `xsl/xr-pdf/lib/structure/content-templates.xsl`, plus two new XSS test instances.
- Tests after the import: `npm run check` and `npm test` pass (663 identical, 0 different).

## XRechnung 4.0: final bundle expected in spring 2027

- Source: <https://xeinkauf.de/xrechnung/version-4/> (page as of 2026-09-24)
- The 4.0.0 pre-release (2026-09-15, already in `spec/xrechnung-4.0-vorversion`) is not meant for
  production use. The bundle (validator configuration, visualization, test suite) is expected in
  spring 2027 and depends on pending CEN validation artifacts. Earlier plans (2026-03-17) said mid to
  late 2026.
- No validity date for 4.0 has been announced yet. XRechnung 3.0 stays in force until at least
  2027-07-31 (<https://xeinkauf.de/xrechnung/versionen-und-bundles/>).
