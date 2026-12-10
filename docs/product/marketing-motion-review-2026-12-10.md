# Marketing motion review, 2026-12-10

This is an internal design note, not a customer comparison. Reviewed the public desktop pages anonymously: [Rasad home](https://rasad-sa.vercel.app/en), [Rasad pricing](https://rasad-sa.vercel.app/en/pricing), [Rasad MCP](https://rasad-sa.vercel.app/en/mcp) and [Rankdar home](https://rankdar.com/). The reference is for timing and clarity, not for claims, design assets, data or feature parity. The competitor's staffing, asset costs and data sources were not verified.

| Area | What we observed | Rasad treatment |
| --- | --- | --- |
| Opening | Rankdar puts a moving radar and changing emphasis above the fold. Rasad opens with a static domain form and five cards, and its radar is below the fold. | Keep the form and cards in place. Give the heading a short entrance and the tool cards a small stagger. Keep the input stable and usable. |
| Radar | Rankdar's sweep, pins and labels are animated together. Rasad has a sweep but it starts behind the opening section. | Start Rasad's existing timed sweep once its illustration is visible. Leave a legible static frame otherwise. |
| Steps and samples | Rankdar's rank story connects the steps to changes in its illustrative panel. Rasad shows a static steps grid and distinctly labelled fictional sample. | Reveal individual steps and report heading. Build a separately reviewed, explicitly fictional interactive walkthrough rather than imitating real rankings. |
| Features, audience and trust | Rankdar uses alternating surfaces and feature examples; most Rasad cards already have structure but arrive at once. | Stagger peer cards or reveal their heading; don't move static content on hover. Leave quantitative and safety disclosures readable. |
| Pricing and FAQ | Rasad already has a billing-period interaction and native FAQ disclosures. | Keep those controls fast and native. Use a short focus/hover response on interactive links; never animate price or button availability as part of scrolling. |
| MCP | Rasad is an honest coming-soon explainer with copyable examples. | Reveal section headings rather than imply a live connect or real AI response. |

Constraints: no dependency, no video, no scroll hijack or persistent loops. The server renders readable content. Intersection is a progressive enhancement; reduce-motion cancels effects and focus cancels an ancestor animation. Keep horizontal layout stable in EN and AR at 390 and 1280 px.
