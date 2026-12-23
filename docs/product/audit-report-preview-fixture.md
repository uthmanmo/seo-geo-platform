# P4 configurable audit report: preview data fixture

The first offline model covers a single saved audit, with Arabic or English layout direction. Unknown, invalid, zero and partial data are distinct. The model uses the exact stored totals and observation date, does not compute an affected-page count from sampled details, and does not imply coverage of unchecked pages. There are no score, ranking, or performance claims.

The caller would need to authorize the audit and populate the counts from the actual stored record. Before adding a renderer or export, confirm report access and template fields, prevent export when required data is missing, and check Arabic shaping, RTL and mixed digits in HTML and PDF. No PDF, route, schedule, billing, or customer data is used by this fixture.

## Synthetic HTML layout

The offline layout uses fixed synthetic copy and the existing typed/validated snapshot fields. Arabic sets document direction to RTL and isolates the numeric counts and UTC stamp; English uses LTR. Manual Chromium checks inspected Arabic at 390 px and English at 780 px, with no horizontal overflow. Missing and invalid snapshots have separate messages and no data rows, partial details are labeled, and measured zero remains zero. The copy is not a ship-ready localization. No route, PDF generator, export button, scheduler, or customer access is present. Before a real renderer, confirm access and template fields, then validate font shaping and pagination in the PDF target separately.

## Configurable synthetic template

The fixture can preview either existing metric or both in the selected order. The default still displays pages checked followed by total findings. Explicit empty, unknown and duplicate selections are rejected without showing report values. A valid selection always keeps the observation timestamp and any partial-details notice; it cannot turn missing coverage into zero. Only fixture code supplies the ordered selection. No saved templates, customer-facing editor, route, PDF export or scheduled delivery.

In the local visual check, the 390 px Arabic view showed findings before pages; the 780 px English view showed findings only. Both retained a measured zero, partial-data note and UTC observation stamp without horizontal overflow. This does not verify a PDF.
