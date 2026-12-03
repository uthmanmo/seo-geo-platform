"""Builds catalog-seed/{ar,en}/<namespace>.json + placeholder locales from spec tables + extra_keys.tsv.
Run: python3 catalog-seed/generate.py  (from the notes folder). Source of truth for seed values = Part 2/3 tables + extra_keys.tsv."""
import re, json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
keys = {}
for f in ["ui-ux-brand-content-spec-v1-part2.md", "ui-ux-brand-content-spec-v1-part3.md"]:
    for l in (root / f).read_text().split('\n'):
        c = [x.strip() for x in l.strip().strip('|').split('|')]
        if len(c) == 3 and re.fullmatch(r'[a-z]+(\.[a-zA-Z0-9]+)+', c[0]):
            keys[c[0]] = {"en": c[1], "ar": c[2]}
for l in (root / "catalog-seed/extra_keys.tsv").read_text().split('\n'):
    if not l.strip() or l.startswith('#'): continue
    k, en, ar = l.split('\t')
    keys.setdefault(k, {"en": en, "ar": ar})
# sanity: braces balanced and same simple placeholders in en/ar
problems = []
def ph(s): return set(re.findall(r'\{([a-zA-Z]+)[,}]', s))
for k, v in keys.items():
    for loc in ("en", "ar"):
        if v[loc].count('{') != v[loc].count('}'): problems.append(f"unbalanced {loc} {k}")
    if ph(v["en"]) != ph(v["ar"]) and not k.startswith("format."): problems.append(f"placeholder mismatch {k}: {ph(v['en'])} vs {ph(v['ar'])}")
def nest(d):
    out = {}
    for k, v in sorted(d.items()):
        parts = k.split('.')[1:]; cur = out
        for p in parts[:-1]:
            if not isinstance(cur.get(p, {}), dict):  # leaf/branch clash -> keep flat
                cur = None; break
            cur = cur.setdefault(p, {})
        if cur is None or (parts[-1] in cur and isinstance(cur[parts[-1]], dict)):
            out['.'.join(parts)] = v
        else:
            cur[parts[-1]] = v
    return out
later = ["fr", "es", "tr", "ur", "id", "de", "pt-BR", "hi"]
ns = sorted(set(k.split('.')[0] for k in keys))
for loc in ["ar", "en"] + later:
    d = root / "catalog-seed" / loc; d.mkdir(exist_ok=True)
    for n in ns:
        sub = {k: (keys[k][loc] if loc in ("ar", "en") else None) for k in keys if k.split('.')[0] == n}
        (d / f"{n}.json").write_text(json.dumps(nest(sub), ensure_ascii=False, indent=2) + "\n")
md = ["| Key | EN | AR |", "|---|---|---|"] + [f"| {k} | {v['en']} | {v['ar']} |" for k, v in sorted(keys.items())]
(root / "catalog-seed/ALL-KEYS.md").write_text("# Full P0 seed catalog (generated; do not edit by hand)\n\n" + "\n".join(md) + "\n")
print(len(keys), "keys;", len(ns), "namespaces;", "problems:", problems or "none")
