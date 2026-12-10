# Owner decisions, 2026-12-10: marketing home v3

Source: the owner's own messages on his authenticated channel, Dec 10, 2026 (Asia/Riyadh).
These amend `docs/design/marketing-home-v3-spec.md` (the spec file itself is unchanged).

## 1. Monthly and annual switch, annual at a discount (11:26, confirmed 11:27)
- Owner (11:26): "الاتنين يتضافوا والسنوي بسعر خصم كويس" (both are added, annual at a good discount).
- Owner (11:27) approved the recommended 20% ("تمام موافق").
- Rule: annual price per plan = monthly price x 12 x 0.8. Shown next to the monthly price behind the switch.
- Build: the discount is ONE constant in code (0.20). Prices come from the approved plan prices only. This reverses the spec's "omit the switch if no annual price is defined": an annual price is now defined.
- Open: how annual billing is charged is not decided and no payment code exists. The switch shows prices only.

## 2. Hero tool cards: all five, no "coming soon" labels (11:26)
- Owner (11:26): "لا ضيف كل الكروت بدون ما تكتب موجود قريبا وضيوف كل المميزات واللى مشً موجود منهم هنظبطهم علطول" (add all cards without a "coming soon" label, add all the features; whatever does not exist yet, we will fix right away).
- Rule: show all five cards (Site audit, AI visibility check, Keyword ideas, Rank tracker, Schema builder) and all listed features, with no availability badges. The owner owns the product claim.
- Constraint kept: no dead links. A card for a tool that is not shipped routes to `/free-audit` or login, with the honest paused-signup text where signup is paused.
- Free/Free trial badges stay only where they match the approved plan facts.
