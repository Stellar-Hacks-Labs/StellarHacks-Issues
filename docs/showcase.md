# Project showcase

`/hackathons/[slug]/showcase` presents the projects of a closed hackathon to sponsors and press.

**When it exists.** The phase is Finalization, Settlement or Completed, and the gallery is Public (`docs/decisions.md` section 5). Any other event, including a cancelled one or a Participants or Restricted one, answers 404 on the page, the widget and the share card alike.

**What it shows.** The entry from the chain, the card the team wrote (title, summary, banner, links, demo video), the place the contract ranked and the prize the frozen table pays for it. It reads no members, scores, wallets or digests. Struck out entries are left off. Links and images must be https.

**Filters.** `?track=` and `?prize=` (`winners` or a place number). They are a plain GET form, so they work without script and a narrowed view is a link. Values the event does not have are ignored. `?lang=tr` selects Turkish.

**Demo videos.** A button over the team's banner. Nothing is requested from a video host until it is pressed, no thumbnail is fetched, and the frame comes from `youtube-nocookie.com` or `player.vimeo.com?dnt=1` only. The page's Content-Security-Policy repeats that list as `frame-src`.

**Share cards.** `/hackathons/[slug]/showcase/card` renders a 1200x630 image for the event, or for one project with `?team=N`. `?project=N` on the showcase makes the Open Graph and Twitter tags point at that project's card. Cards fetch no remote image.

**Widget.** `/embed/[slug]` is a static HTML document for an iframe on an organizer's site (`?track=`, `?limit=1..12`, `?lang=`). Its policy is `default-src 'none'` with `img-src https:` and `frame-ancestors *`: no script, no form, no cookie, any site may frame it. The showcase page itself is `frame-ancestors 'self'`. The page prints a ready-made snippet.

**Budgets.** See `docs/performance-budgets.md`. The page ships one small client component (the video facade); the widget ships none.
