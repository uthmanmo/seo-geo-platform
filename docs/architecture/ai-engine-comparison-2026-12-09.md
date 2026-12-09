# AI answer engines: official APIs, cost per run and the "premium class" definition

Date: 2026-12-09. Docs only. Source: public vendor docs and pricing pages read on this date (links at the end). No account, key or API call was used. Prices change; re-read them before any real build. Answers question 2 of ADR-016 (which other engines, and what "premium" means) for the owner.

## 1. Engines with an official API that returns sources

| Engine (official API) | Official API | Search price | Sources returned | Hard cap on searches per request | Data default |
| --- | --- | --- | --- | --- | --- |
| OpenAI (Responses API, `web_search`) | Yes | $10 per 1,000 calls, plus search content tokens at model rates | `url_citation` annotations; full list of consulted URLs with `include: web_search_call.action.sources` | Not found in the docs I read (UNVERIFIED) | Not used for training by default; abuse-monitoring logs kept up to 30 days by default; Zero Data Retention or Modified Abuse Monitoring only for eligible customers |
| Google Gemini (Gemini API, Grounding with Google Search) | Yes | Gemini 3 and newer: 5,000 free search requests per month shared across models, then $14 per 1,000 requests (daily cap 1,500). Billed per search query the model runs, which can exceed what the response lists | `url_citation` annotations with start and end index; the docs also describe grounding metadata | Not found (UNVERIFIED). The billed count can be higher than the queries shown | Paid quota: prompts and responses not used to improve Google products. Free quota: content is used and human reviewers may read it. Do not use the free quota for customer prompts |
| Anthropic Claude (Messages API, `web_search` tool) | Yes | $10 per 1,000 searches plus search results counted as input tokens. A failed search is not billed | `citations` with URL, title and `cited_text` | Yes: `max_uses` on the tool (documented) | Conversation content not retained by default, except "Covered Models", which require 30-day retention. Web search is eligible for Zero Data Retention, but the newer tool versions need `allowed_callers: ["direct"]` for that |
| Perplexity (Agent API, `web_search` tool) | Yes | $2.50 per 1,000 calls (standard), $1.00 per 1,000 (fast), plus model tokens at the chosen model's rate | `search_results` items (title, URL, date). The example in the docs shows empty inline `annotations`, so inline citations are not confirmed (UNVERIFIED) | Not found (UNVERIFIED) | No training by default; Zero Data Retention is not default and needs a written agreement; third-party model terms also apply |
| Perplexity Search API (no answer, ranked results only) | Yes | $5.00 per 1,000 requests ($1.00 fast) | Ranked results with page text; no generated answer | n/a | as above |

Notes that matter for the product:

- The Perplexity Agent API is a router: its catalog lists models from OpenAI, Anthropic, Google, xAI and others. Calling it with another vendor's model does not measure "what Perplexity answers". Which Perplexity model, if any, is its own answer engine was not verified here. Internal records must name the real model behind a routed call.
- An API call is not the consumer app (ChatGPT, Gemini app, Claude app, Perplexity app), and answers can differ. Owner decision 2026-12-09: the customer UI shows no engine label and no such disclaimer. Internal records still name the real provider and model.
- xAI (Grok) and others were not verified. The xAI models page I read lists token prices only; no search or citation facts were confirmed, so it is left out.

## 2. Cost per sample (one run of one prompt)

Assumptions (UNVERIFIED, not measured): 1 search per sample; base case 3,000 input and 800 output tokens (the figures in `ai-visibility-credit-config.md`); heavy case 10,000 input and 1,500 output tokens, because search results are billed as input tokens and may be larger than the base case. Standard list prices, no cache, no batch, no payment fees. Token rates from the vendors' pricing pages on 2026-12-09, per million tokens (input / output).

| Model (vendor) | Tokens in / out | Search fee | Cost per sample, base | Cost per sample, heavy |
| --- | --- | --- | --- | --- |
| gpt-6-luna (OpenAI) | $0.10 / $0.50 | $0.010 | $0.0107 | $0.0118 |
| Claude Haiku 5.5 (Anthropic, prompts up to 100k) | $0.10 / $0.50 | $0.010 | $0.0107 | $0.0118 |
| gpt-5.4-mini (OpenAI) | $0.75 / $4.50 | $0.010 | $0.0158 | $0.0243 |
| Gemini 3.1 Flash-Lite (Google) | $0.25 / $1.50 | $0.014 | $0.0160 | $0.0188 |
| Gemini 3.8 Flash (Google, price through 2026-12-31) | $0.75 / $3.75 | $0.014 | $0.0192 | $0.0271 |
| gpt-6.2-sol (OpenAI) | $2 / $10 | $0.010 | $0.0240 | $0.0450 |
| Claude Sonnet 5.5 (Anthropic) | $2 / $10 | $0.010 | $0.0240 | $0.0450 |
| Gemini 3.1 Pro Preview (Google) | $2 / $12 | $0.014 | $0.0296 | $0.0520 |
| Claude Opus 5.5 (Anthropic) | $4 / $20 | $0.010 | $0.0380 | $0.0800 |
| gpt-6.2-astra (OpenAI) | $8 / $40 | $0.010 | $0.0660 | $0.1500 |
| Perplexity Agent `web_search` alone | model tokens extra | $0.0025 | $0.0025 + tokens | $0.0025 + tokens |

Which of these models support the vendor's search tool was not checked per model (UNVERIFIED). The Gemini free monthly search allowance (5,000) is ignored: it is for testing, and the free quota's data terms rule it out for customer prompts. Anthropic's newer tokenizer produces about 30% more tokens for the same text (their pricing page), not applied above, so Claude rows are low by up to that much on token cost.

## 3. Proposed definition of "premium engine"

Revenue per credit: Pro $79 / 5,000 = $0.0158; Agency $199 / 20,000 = $0.00995 (Basic has no AI visibility).

- Standard class: estimated cost per sample at most $0.020 (base case, 1 search). At this cost the Agency Check at 10 credits keeps about 40% gross margin (3 samples = $0.060 against $0.0995) and the Agency tracked run at 5 credits keeps about 60%.
- Premium class: more than $0.020 and at most $0.035 per sample. At the limit, the Agency Check at 15 credits keeps about 30% and the Agency tracked run at 8 credits about 56%.
- Over $0.035 per sample: not sold at the 10/15 and 5/8 prices. Needs its own price or is left out of the plan.
- Classification is from measured cost, not list price. After the first real usage, each engine and model is re-classed from its average measured cost per sample. A model whose measured cost sits more than 25% above its class limit over a rolling window triggers a notice (existing `sv_trg_notices` pattern) and is not auto-reclassed.
- The class lives in the binding config next to the model id, so it is data, not code.

Result with the numbers above, base case: standard = gpt-6-luna, Claude Haiku 5.5, gpt-5.4-mini, Gemini 3.1 Flash-Lite, Gemini 3.8 Flash. Premium = gpt-6.2-sol, Claude Sonnet 5.5, Gemini 3.1 Pro Preview (just under the limit, and above it in the heavy case). Over the limit = Claude Opus 5.5 (base $0.038), gpt-6.2-astra. In the heavy case gpt-6.2-sol, Claude Sonnet 5.5 and Gemini 3.1 Pro Preview all move past $0.035, which is why measurement comes first.

## 4. Gross margin at 10/15 and 5/8 credits

Margin = 1 - cost / revenue. Check = 3 samples. Tracked run = 1 sample. P = Pro, A = Agency. Base case, then heavy case.

| Model | P track 5 / 8 | A track 5 / 8 | P check 10 / 15 | A check 10 / 15 |
| --- | --- | --- | --- | --- |
| gpt-6-luna, base | 86% / 92% | 78% / 87% | 80% / 86% | 68% / 78% |
| gpt-5.4-mini, base | 80% / 87% | 68% / 80% | 70% / 80% | 52% / 68% |
| gpt-5.4-mini, heavy | 69% / 81% | 51% / 70% | 54% / 69% | 27% / 51% |
| Gemini 3.1 Flash-Lite, base | 80% / 87% | 68% / 80% | 70% / 80% | 52% / 68% |
| Gemini 3.1 Flash-Lite, heavy | 76% / 85% | 62% / 76% | 64% / 76% | 43% / 62% |
| Gemini 3.8 Flash, base | 76% / 85% | 61% / 76% | 63% / 76% | 42% / 61% |
| Gemini 3.8 Flash, heavy | 66% / 79% | 45% / 66% | 48% / 66% | 18% / 45% |
| gpt-6.2-sol or Claude Sonnet 5.5, base | 70% / 81% | 52% / 70% | 54% / 70% | 28% / 52% |
| gpt-6.2-sol or Claude Sonnet 5.5, heavy | 43% / 64% | 10% / 43% | 15% / 43% | -36% / 10% |
| Gemini 3.1 Pro Preview, base | 63% / 77% | 41% / 63% | 44% / 63% | 11% / 41% |
| Gemini 3.1 Pro Preview, heavy | 34% / 59% | -5% / 35% | 1% / 34% | -57% / -5% |
| Claude Opus 5.5, base | 52% / 70% | 24% / 52% | 28% / 52% | -15% / 24% |
| gpt-6.2-astra, base | 16% / 48% | -33% / 17% | -25% / 16% | -99% / -33% |

What this says (all UNVERIFIED until real usage is measured):

- Standard-class engines stay profitable on both plans at 5 credits (tracking) and 10 credits (Check) in the base case. In the heavy case the Agency Check on gpt-5.4-mini and Gemini 3.8 Flash falls to 18% to 27%.
- The Agency Check at 10 credits is the weakest standard-class cell. It is where a price or sample-count change would be needed first.
- Premium-class engines at 15 and 8 credits are profitable in the base case but thin or negative for Agency in the heavy case (Gemini 3.1 Pro Preview, gpt-6.2-sol, Sonnet 5.5). A token cap per sample (max output tokens, search context set to low) is part of the cost control, not optional.
- Opus-class and gpt-6.2-astra-class models do not fit these prices on Agency, even in the base case.
- Free search allowances (Gemini) are not counted. Plan Basic has no AI visibility.
- Failed samples: Anthropic does not bill a failed search; the other vendors' failed-call billing was not checked.

## 5. Recommendations for the owner

1. Start with OpenAI as the first engine, as decided, with a standard-class model. Add one more engine only when it brings a real difference (a different answer source). Anthropic is the easiest to cap (`max_uses` is documented) and its search tool is ZDR-eligible; Gemini has the cheapest token rates but billed search queries can exceed the request, and it needs the paid quota.
2. Treat "premium" as the data-driven class above, not a vendor list. Sell the 15 and 8 credit prices only for models measured at or below $0.035 per sample.
3. Keep the Agency Check at 10 credits under review: it has the lowest margin with a standard model in the heavy case.
4. Before any real call: supplier terms per engine (sub-processor list, retention) and the zero-retention question stay a pre-launch condition (see the ADR-016 addendum).

## Sources (read 2026-12-09)

- OpenAI pricing: https://developers.openai.com/api/docs/pricing
- OpenAI web search guide: https://developers.openai.com/api/docs/guides/tools-web-search
- OpenAI data controls: https://developers.openai.com/api/docs/guides/your-data
- Google Gemini pricing: https://ai.google.dev/gemini-api/docs/pricing
- Google Search grounding: https://ai.google.dev/gemini-api/docs/google-search
- Gemini API additional terms: https://ai.google.dev/gemini-api/terms
- Anthropic web search tool: https://docs.anthropic.com/en/docs/agents-and-tools/tool-use/web-search-tool
- Anthropic pricing: https://docs.anthropic.com/en/docs/about-claude/pricing
- Anthropic data retention: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- Perplexity pricing: https://docs.perplexity.ai/guides/pricing
- Perplexity Agent API models: https://docs.perplexity.ai/docs/agent-api/models
- Perplexity privacy and security: https://docs.perplexity.ai/guides/privacy-security
- xAI models: https://docs.x.ai/docs/models
