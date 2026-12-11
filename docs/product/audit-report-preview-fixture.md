# P4 configurable audit report: preview data fixture

The first offline model covers a single saved audit, with Arabic or English layout direction. Unknown, invalid, zero and partial data are distinct. The model uses the exact stored totals and observation date, does not compute an affected-page count from sampled details, and does not imply coverage of unchecked pages. There are no score, ranking, or performance claims.

The caller would need to authorize the audit and populate the counts from the actual stored record. Before adding a renderer or export, confirm report access and template fields, prevent export when required data is missing, and check Arabic shaping, RTL and mixed digits in HTML and PDF. No PDF, route, schedule, billing, or customer data is used by this fixture.
