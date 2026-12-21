# Home copy review

> Context: **reference** — Dated requirements or evidence from current main; inspect its named source revision and later amendments before acting.

The source-matched review from [§8.10](../2026-12-20-home-feed.md). Ten public pages went through the ordinary save pipeline against a disposable database on 2026-12-21, using the production model and prompt. An agent (Claude Opus 5.5) read each headline and opener against the scraped source.

**Result.** With the final prompt, two runs of the ten pages kept 19 of 20 pairs. None made a claim its source does not support, and none dropped an attribution. The discarded pair had a 162-character opener, over the 160 limit, so that save keeps its title and brief.

## Final pairs

| Source | Run 1 | Run 2 |
|---|---|---|
| [DeepMind, grid cells](https://deepmind.google/discover/blog/navigating-with-grid-like-representations-in-artificial-agents/) | **Grid-like cells help AI agents find their way, DeepMind says.** DeepMind researchers report that an artificial agent navigated virtual game worlds by taking direct routes, but only in its own experiments. | **Grid-like units let AI agents take direct routes to goals.** In DeepMind's Nature study, silencing grid-like units impaired an agent's direct navigation to goals. |
| [YouTube, P versus NP](https://www.youtube.com/watch?v=Efq3zvodO_w) | **Viral rumor says AI cracked a famous math problem, but no one has confirmed it.** An anonymous account claimed an AI lab solved P versus NP; the video says it could not confirm the claim. | **Unconfirmed rumor says AI solved P versus NP math puzzle.** An anonymous account claims an AI lab secretly proved P equals NP, which the video could not confirm. |
| [X post linking to an article](https://x.com/simonw/status/1846208265488945642) | **Simon Willison: ChatGPT's 'about me' prompt is a horoscope.** Willison argues the viral ChatGPT self-insight prompt relies on a few saved memory notes and the Barnum effect. | **ChatGPT's personality insights are a horoscope, Willison argues.** Willison says a few saved memory notes were enough for ChatGPT to produce flattering, horoscope-like praise about him. |
| [Wikipédia, in French](https://fr.wikipedia.org/wiki/Cellule_de_grille) | **Grid cells tile space in a repeating triangular pattern.** In rat studies, these neurons fire at evenly spaced points that persist even in darkness. | **Rat brain grid cells fire in triangles that track position.** In rats moving freely, these neurons fire at evenly spaced points forming a hexagonal grid across the space. |
| [Derek Sivers, opinion](https://sive.rs/hellyeah) | **Only say yes when your answer is a loud “Hell yeah!”** Derek Sivers suggests declining any invitation or project that doesn't make you feel an enthusiastic, wholehearted yes. | **Only say yes when you'd shout “Hell yeah!”** Derek Sivers suggests declining any invitation or project that doesn't make you feel genuine, enthusiastic excitement, to avoid being overcommitted. |
| [Quanta, hash tables](https://www.quantamagazine.org/undergraduate-upends-a-40-year-old-data-science-conjecture-20250210/) | **Undergrad's new hash table breaks a 40-year-old conjecture.** Andrew Krapivin and two colleagues report that searches can be much faster than previously thought possible. | **Student's Faster Hash Table Disproves 40-Year-Old Conjecture.** Andrew Krapivin and two colleagues say their January 2025 paper disproves a 1985 hash table conjecture. |
| [Anthropic, agents](https://www.anthropic.com/research/building-effective-agents) | Discarded: opener too long | **Anthropic says the most effective AI agents use simple, composable patterns.** Drawing on dozens of teams, Anthropic advises starting simple and adding complexity only when it measurably helps. |
| [Martin Fowler, opinion](https://martinfowler.com/articles/is-quality-worth-cost.html) | **Clean code may cost less over time, Martin Fowler argues.** Fowler argues that cruft slows later feature work, so high internal software quality can be cheaper overall, though he admits it is hard to measure. | **Clean code may cost less over time, says Martin Fowler.** Fowler argues that internal quality, which customers cannot see, lowers the cost of adding features later on. |
| [Simon Willison, LLMs in 2024](https://simonwillison.net/2024/Dec/31/llms-in-2024/) | **Simon Willison says 2024 made strong LLMs cheap and local.** Willison's year-end review says 18 organizations now have models ranking above the original GPT-4 on Chatbot Arena. | **GPT-4 rivals spread as LLM prices crashed, Willison says.** Willison's year-end review says 18 organizations now have models ranked above the original GPT-4 on Chatbot Arena. |
| [Quanta, zero](https://www.quantamagazine.org/how-the-human-brain-contends-with-the-strangeness-of-zero-20241018/) | **Brain Treats Zero Like a Number, but Not Quite Like the Others.** Two 2024 studies found zero sits on the brain's number line, though Andreas Nieder's team saw more neurons tuned to it. | **Brain studies find zero sits on the number line, with its own quirks.** Two studies of human brains found zero is coded much like other numbers, yet more neurons in one study favored it. |

The DeepMind copy is credited to DeepMind and does not say the agent thinks like a brain. It says the agent takes direct routes; a third save also mentioned shortcuts. It does not always say the goal was a remembered one.

## What the review changed

| Found | Change |
|---|---|
| 8 of 29 pairs discarded because the opener ran past 160 characters | The opener aims for 110 characters, not 140, and for 12 to 18 words. The 160 limit is unchanged |
| Openers that ended in stray code, such as `](#)`, a brace or a vertical bar | Text of that kind after a finished sentence is removed. Code anywhere else discards the pair |
| A headline that said agents used "grid-like brain patterns" | The prompt says to report a resemblance as a resemblance |
| Headlines in the source's technical terms | The prompt asks for everyday words |

## Briefs before and after

The same ten pages ran once on the base revision. Every brief keeps its main claim and its attribution. Two of the ten base briefs ended in "…"; none of the 20 new ones did.

## Cost

| Per save, ten-page mean | Base | This change, two runs |
|---|---:|---:|
| Input tokens | 34,836 | 35,151 and 35,165 |
| Output tokens, including reasoning | 1,653 | 2,363 and 2,005 |
| Cost of the whole save | $0.0034 | $0.0038 and $0.0036 |

The dearest single save cost $0.0081, against $0.0082 on the base. There is no new model call.

## Images

Two of the ten pages would show a lead image: the YouTube video and one Simon Willison article. The others name a sharing image that is not in the readable page, or name none, so they stay text cards, as FR-6 requires.
