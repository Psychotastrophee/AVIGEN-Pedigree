# Source data and verification policy

- Original source: `INFO_COMBINED.pdf`, 11 scanned pages supplied by the project owner. The scans include breeders' names, phone numbers, email and postal addresses, so the file is kept privately (in `data/sources/`, which Git ignores) and is not part of the public repository. Records cite it by file name and page.
- Curated import: `data/sample-data/pedigree-transcriptions.json`; each record has a source `page` and internal seed key. It is **not** a claim of independent historical verification.
- Seeded identities are linked using source-local `key` values and stable database IDs (`seed-<key>`), with source IDs preserved on rerun.
- Visible annotations (`color`, `loft`, `country`, `notes`) are only included where apparent in pedigree boxes. **No genotype was inferred from phenotype.**
- Explicitly flagged: The page 4 dam ring `24-28` does not show issuing authority; record is `PENDING`/`PRIVATE` so an administrator can review it.
- Naming discrepancy: Page 3 says `BLUE HOPE` for `PK 25-927541 F`; page 9 says `BLUE BLADE` with apparently the same ring. Preserve the conflict as a note; do not merge as confirmed aliases.
- Additional pages have root records without parent links where reliable transcription is incomplete. No fake ancestors are generated.
- Pages 5, 6, and 7 repeat Star Harry's pedigree in variants; one manually chosen relationship set from page 5 was used to avoid duplicate branches.
- Photo files are not extracted into bird portraits: the user-uploaded source includes pedigree diagrams, not independently cleared individual bird photographs.
- Admin workflow accepts new source-page citations, race records, and manual corrections. Published edits are audit-logged.

## Seed hierarchy depth

- Blue Hope: root + parents + grandparents + great-grandparents + great-great-grandparents (where the page shows these).
- Silver Stone: root + four predecessor generations (where shown on page 10).
- Golden Hera / Star Harry: root + verified displayed ancestry tiers.
- Remaining records: root-level identity entries until relationships are reviewed.

## Important restrictions

The PDF can contain misspellings, transcription ambiguities, and atypical notation. Ring strings are stored exactly as transcribed where practical; some documents use `V` or female pictograms for hens. `ringNumber` is searchable but deliberately **not** a global primary key. Two birds from different issuers could otherwise collide.

The database's bird primary key is `Bird.id`, and `fatherId` / `motherId` are nullable foreign keys to `Bird.id`. A lineage is a graph, not an independent duplicate of every ancestor per pedigree sheet.

## Name and ring corrections (December 2026)

Every seeded name and ring was re-read against the rendered PDF pages. 28 records were corrected in `pedigree-transcriptions.json`, for example:

- Page 3 (Blue Hope): `IJzeren As` and `IJzeren As Jr` (Dutch capital IJ), `Zlatan`, `Golden OLR Hen`, and ring `BE 19-6052227`.
- Page 4 (Golden Hera): `Grandson of Hercules` (loft Mast-Schaper Pigeons) and `34th NPO St. Vincent`.
- Page 5 (Star Harry): the Ringlose 12 line (`Inbred Ringlose 12`, `Double Grandson of Ringlose 12`, `Inbred Ringlose`), `Inbred Jonge Bliksem`, `Granddaughter of Eurostar 802`, and their `03145-…` rings.
- Page 10 (Silver Stone): `Meeuwke Orléans`, `Zwarte Orléans`, `Rode Lambrechts`, `BamBam (2× 1st Noyon)`, the Olympic Rosita's Brother line, the two Wijnants-Geudens birds, and ring `BE 12-6260513`.
- Title records: `Top 72`, `Porsche Boy`, `Steffl × Sedna` and `Red Blade` (ring `089`), with their lofts and notes.

Spellings that look unusual but are printed that way on the source (for example `Hr Beautyful`, `Tweezentestigue`) were kept.

Existing databases are brought up to date with `npm run db:refresh-names`. It reads `data/sample-data/display-name-corrections.json` and changes a bird only while its name still matches the old seeded value, so names edited by an administrator and birds added by users are never overwritten. The old name is kept as an alias so searches for it still work, and a ring is only replaced while it still equals the old seeded ring. Running it again changes nothing.
