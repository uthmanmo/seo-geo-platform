# GEO evaluator: offline counting fixture

This is the binary arithmetic for one supplied slice of the P3-05 evaluation. The caller supplies boolean expected and observed labels, or null for unavailable values. Counts include the number evaluated and skipped so missing labels cannot inflate the apparent coverage. Precision, recall and F1 are null when their respective denominators are zero. A measured zero is retained.

The unit tests use hand-checked boolean pairs, not answer texts, a gold dataset, or evidence of model accuracy. No provider is called. The actual evaluation still needs permission to use and store the data, independent human labeling and adjudication, a held-out sample, per-language and per-engine reporting, and approved thresholds. No accuracy or ranking claim, live test, output display, or release is implied.
