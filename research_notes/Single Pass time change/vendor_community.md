# Single Pass return-time change: vendor and community evidence

Research conducted January 1, 2027. Prioritize 2025–2026 material; older sources marked as such. All Thrill Data page quotes below were fetched live on Jan 1, 2027 (Thrill Data's own status stamp on those pages reads "Status as of 12/27/2026"). Where a fact comes from the earlier AutoLL-3 research notes (`research_notes/Lightning Lane auto booking vendors/`) rather than a fresh fetch this session, it is marked as such.

## Key Question 1: What EXACTLY does Wait Magic (Thrill Data) claim about Single Pass modification?

### Takeaway
Thrill Data explicitly and repeatedly claims that Wait Magic can change the return time of an **already-purchased** Single Pass (it can never *buy* one), that this works both pre-visit and on park day, and that it is subject to Disney availability with Disney confirming the final time. Customer evidence of it actually working is thin but exists (one TouringPlans user reports Wait Magic modified "a GotG LLSP"); no customer report of a *failure* specific to Single Pass was found.

### Cited Findings

**Thrill Data's own claims (primary sources, fetched Jan 1 2027):**
- FAQ, verbatim: "Does Wait Magic work with Lightning Lane Single Pass? — Yes and no! If you purchase Single Pass, we can modify your return times for you. We can't purchase Single Pass for you though. Setup an Alert to get notified of any availability Instead. But we can **modify** the return time of an already purchased Lightning Lane Single Pass!" — [Wait Magic FAQ / product page FAQ](https://www.thrill-data.com/llmp) (same FAQ text appears at [thrill-data.com/waitmagic/faq](https://www.thrill-data.com/waitmagic/faq))
- FAQ, verbatim: "Can Wait Magic modify times? — Yes, searches can be set to modify the return time of existing Lightning Lane bookings! **This works before and on the day of your visits, for Single Pass & Multi Pass Lightning Lanes.**" — [thrill-data.com/llmp](https://www.thrill-data.com/llmp)
- Feature list includes "Modify time of existing Lightning Lane Single Passes" — [thrill-data.com/llmp](https://www.thrill-data.com/llmp)
- Search-limit section defines two Single Pass-capable search categories: "Multi Pass/Single Pass Day Of Modification Types" and "Multi Pass/Single Pass Pre-Booking Modification Types" (Modify Booking, Modify Until Stopped, Swap Attraction), each capped at "top 5 by priority search at a time". "Day Of means the day you are physically in a park. Pre-Booking means the period before the actual day of visit." — [thrill-data.com/llmp](https://www.thrill-data.com/llmp)
- Guide ("Plan Your Park Day With Wait Magic"), section headed "Single Pass: You Buy It, We Can Move It": "Lightning Lane Single Pass is bought one attraction at a time. Wait Magic can't buy a Single Pass for you. Once you've bought one, it can change its return time, **the same way a Modify Booking search changes a Multi Pass Lightning Lane.**" Conditions stated: the search party must match exactly the guests on the pass; the pass "has to be in plans Your Thrill Data Agent can see" (F&F plan-sharing setting "Allow Your Thrill Data Agent to view all of your resorts and tickets"); "Single Pass searches can work before your visit day, and they count toward your top 5 modification searches"; "A Single Pass attraction can't be the ride you swap to in an Attraction Swap." — [thrill-data.com/waitmagic/guides/plan-your-park-day](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day)
- Same guide, on Disney's role in the result: "**For Single Pass changes, Disney confirms the final time, and in rare cases it may differ from the time Wait Magic selected.** All of this depends on availability. Search results are never guaranteed." — [plan-your-park-day guide](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day) (this caveat also appears in the [create-a-search guide](https://www.thrill-data.com/waitmagic/guides/create-a-search))
- Behavior when a New Booking / Book then Modify search targets a Single Pass attraction: Wait Magic "turns it into a modify search once the search starts running" — it will never purchase. — [create-a-search guide](https://www.thrill-data.com/waitmagic/guides/create-a-search); [start-here guide](https://www.thrill-data.com/waitmagic/guides/start-here)
- Documented failure modes for Single Pass searches: "You have not purchased Single Pass yet, have not shared all your plans with your agent, are searching the wrong party members, **or already redeemed your booking**. Remember, we can only modify Single Pass times, not book them." On park day such a search "pauses itself." — [fix-a-problem guide](https://www.thrill-data.com/waitmagic/guides/fix-a-problem); [plan-your-park-day guide](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day)
- Modify-search time rule (applies to Single Pass too): a Modify Booking search "only changes it to an earlier time inside the window. It never moves it later" when the held time is already inside the target window; it may move later only to pull an out-of-window time into the window. — [create-a-search guide](https://www.thrill-data.com/waitmagic/guides/create-a-search)

**Thrill Data community forum (vendor's own support forum):**
- Dec 28, 2025: user set up a "new booking" search for a Tron LLSP with no existing Tron booking; the search flipped from "new" to "mod" without booking anything. Webmaster reply: "We Cannot purchase Single Passes for you, just modify them after you purchase them." — [Thrill Data forum topic 343](https://talk.thrill-data.com/topic/343-llsp-tron-going-from-new-to-mod-without-booking/)
- May 27, 2026: user asked whether Wait Magic will book a Tron Single Pass using the payment type on file. Webmaster reply: "To secure a Single Pass, you have to use an Alert. We can only modify Single Passes." — [Thrill Data forum topic 507](https://talk.thrill-data.com/topic/507-payment-capability/)

**Customer-verified behavior:**
- One TouringPlans forum user (trip report, Oct 2025, recorded in the prior research note `technical_mechanics.md` from that thread): Wait Magic "was never quick enough to grab a LL on a drop. But it did modify a couple LLMPs over four days and **a GotG LLSP**" — i.e., a customer observed Wait Magic changing a Guardians of the Galaxy Single Pass time. — [TouringPlans: Standby Skipper vs Thrill Data Wait Magic](https://forum.touringplans.com/t/standby-skipper-vs-thrill-data-wait-magic/105515) (quote captured in prior AutoLL-3 notes; thread not re-fetched this session)
- No customer report was found anywhere showing a Wait Magic Single Pass modification *failing* (e.g., a 410 or error), nor any customer discussing the mechanics of how it does it.

**What Thrill Data does NOT say:**
- No statement that Single Pass modification is same-day-only — the opposite: pre-visit modification is explicitly a supported search category.
- No statement that the guest must be in the park to change a Single Pass; pre-visit searches are supported. (The only in-park-adjacent constraint documented is that a search pauses if the pass is "already redeemed.")
- No disclosure of the API path or how the modify request is formed; the only mechanics disclosed are the user-visible ones above.

### Inferences
- Wait Magic's Single Pass support is a genuine, repeatedly-documented product feature (FAQ + three guide pages + search-type taxonomy + forum support answers), not a one-off marketing sentence — it is the most explicit Single Pass-modify claim in the market.
- "Disney confirms the final time, and in rare cases it may differ from the time Wait Magic selected" strongly suggests Wait Magic's Single Pass change goes through an offer/confirm flow where Disney can assign a different time than requested — consistent with a change-offer (rather than a pure time-set) API semantics, and a hint that AutoLL-3 should expect Disney-side time substitution on Single Pass changes.
- The "already redeemed" pause condition matches Disney's published rule that arrival-window changes end at the start of the window / redemption (see Key Question 4), suggesting Wait Magic's modify loop simply stops when the pass is no longer modifiable.

### Gaps
- No Thrill Data statement about whether their Single Pass modify ever encounters a *paid* change offer (Fast Forward documents that case; Wait Magic does not mention it).
- The TouringPlans "GotG LLSP" customer quote is from the prior research pass; a fresh fetch of that thread was not done this session, so only one quote's exact wording is second-hand here.
- No Thrill Data documentation of what happens if the Single Pass modify offer comes back as a checkout/payment-type offer.

## Key Question 2: Do any OTHER vendors claim or demonstrably do Single Pass time changes?

### Takeaway
Exactly one other vendor — Mickey Alerts Fast Forward — claims to move an already-bought Single Pass earlier (on the guest's own account), and it documents an important edge case: when Disney returns a *paid* change offer for a Single Pass, Fast Forward stops and hands it to the user. Standby explicitly excludes Single Pass; Rope Drop Hero explicitly refuses to move Single Pass bookings; Standby Skipper does nothing with them; LaneSkip claims only to "manage" Individual Lightning Lanes without saying whether it buys or re-times them; PixieQueue doesn't discuss Single Pass at all.

### Cited Findings

**Mickey Alerts "Fast Forward" (modifies on the guest's own Disney account; guide "checked December 2026"):**
- Dedicated "Single Pass rides" section: "Single Pass rides, the headliners Disney sells one at a time, are a purchase from Disney, so they work differently. When you add one in Fast Forward, we text you the moment it goes on sale for your day. You handle the purchase in the Disney app." — [mickeyalerts.com/how-fast-forward-works](https://mickeyalerts.com/how-fast-forward-works)
- "**Fast Forward moves it earlier too, at Walt Disney World and at Disneyland**: open its Lane and turn on Keep moving it earlier. Fast Forward asks Disney for an earlier time for the same ride and the same guests, and moves it when Disney has one. **If Disney asks for payment to change the time, Fast Forward stops and tells you.**" — same page
- Troubleshooting table: "'Disney asked for payment, so this one is yours to finish in the Disney app' — The only offer Disney had was a paid one, usually a Single Pass. You handle the purchase in the Disney app. Once you hold it, it shows in Fast Forward with a Single Pass badge. To move it earlier, open its Lane and turn on Keep moving it earlier." — same page
- A status line exists for passes Disney won't re-time: "Unsupported · Disney does not offer time changes for this pass." — same page
- Single Pass is excluded from party-merging: "A Single Pass is different: Move together leaves it out, and each one is changed on its own in the Disney app." — same page
- Fast Forward's general modify mechanics (relevant because Single Pass moves use the same machinery): "Each time it checks a ride, Fast Forward asks Disney for a return time for your own party and takes a time that fits in that same step"; "You keep your current time until the earlier one is confirmed"; moves are "final only after Disney confirms it and Fast Forward re-reads your plans." — same page
- Fast Forward runs on the customer's own connected Disney sign-in (stored, encrypted password) — confirmed in prior notes and consistent with this page's account model. — [prior note technical_mechanics.md](https://mickeyalerts.com/how-fast-forward-works); [mickeyalerts.com/disney-sign-in-help](https://mickeyalerts.com/disney-sign-in-help)

**Standby (joinstandby.com, Booking Assist):** explicitly out of scope.
- "Walt Disney World only. It does not book Single Pass or Premier Pass, and it does not make your 7:00 AM advance selections." — [joinstandby.com/best-lightning-lane-bot-2027](https://joinstandby.com/best-lightning-lane-bot-2027) (page dated Dec 15, 2026)
- Standby's own ranking calls Wait Magic "Best for changing Single Pass times" and describes Wait Magic as able to "change the time of a Single Pass you already bought"; in its FAQ: "Wait Magic … can swap rides and change Single Pass times" — same page.

**Rope Drop Hero (+ RopeDrop Park Concierge):** explicitly refuses.
- FAQ: "Single Pass bookings are not moved automatically. My Disney Experience remains the place to confirm the final result." and "Can Rope Drop Hero book Lightning Lane Single Pass? No. Rope Drop Hero does not currently automate Single Pass booking. Use My Disney Experience for Single Pass purchase and confirmation." — [ropedrophero.com/faq](https://ropedrophero.com/faq/)
- RopeDrop's Nov 29, 2026 comparison table lists Rope Drop Hero and Park Concierge Single Pass = "No"; Park Concierge also doesn't move held passes. — [ropedropplanner.com/wdw/lightning-lane/booking-services](https://ropedropplanner.com/wdw/lightning-lane/booking-services)
- Rope Drop Hero's own rules guide (rules checked Dec 31, 2026) still documents the in-app Single Pass change as something the *guest* does: "Changing a Single Pass — You can change the arrival window in the My Disney Experience app, subject to availability." — [ropedrophero.com/guides/lightning-lane/modify](https://ropedrophero.com/guides/lightning-lane/modify/)

**LaneSkip:** ambiguous claim, older terminology.
- FAQ: "Do you book Individual Lightning Lanes (paid rides)? — LaneSkip can manage both Multi Pass Lightning Lanes (included with your ticket) and Individual Lightning Lanes (premium paid rides like Tron, Guardians, etc.). We help you get the best times for both." — [laneskip.com/faq](https://www.laneskip.com/faq)
- RopeDrop's independent reading (checked Nov 29, 2026): LaneSkip "Says it manages Individual Lightning Lanes; doesn't say it buys them"; Single Pass row for LaneSkip is not a clear yes. — [ropedropplanner.com comparison](https://ropedropplanner.com/wdw/lightning-lane/booking-services)
- LaneSkip's "auto time improvement" description ("we'll swap your 6pm for [2pm] when one opens up") is written about Multi Pass; whether it applies to purchased Single Passes is not stated. — [laneskip.com](https://www.laneskip.com/)

**Standby Skipper:** nothing. FAQ says it doesn't and can't modify booked LLMs and doesn't book Single Pass (verified in prior notes; corroborated by Standby's comparison table, Single Pass row = "No"). — [standbyskipper.com/faq](https://www.standbyskipper.com/faq); [joinstandby.com comparison](https://joinstandby.com/best-lightning-lane-bot-2027)

**PixieQueue:** silent. Its homepage markets "auto-books Lightning Lane passes for your entire party," "Every Lightning Lane ride across Walt Disney World," F&F connection, up to 12 guests — but makes no claim about Single Pass purchases, Single Pass time changes, or modification of held passes at all. — [pixiequeue.app](https://pixiequeue.app/)

**Plaidy** is not a separate vendor: it is Mickey Alerts' in-app chat assistant that reads/edits Fast Forward goals ("Plaidy explains all of this in chat… can book over a plan or work around it again"). — [mickeyalerts.com/how-fast-forward-works](https://mickeyalerts.com/how-fast-forward-works)

**Third-party synthesis (RopeDrop, Nov 29 2026):** "None of them says it buys Single Pass… Wait Magic can move the return time of a Single Pass you already bought; Mickey Alerts texts you when Single Pass goes on sale; LaneSkip says it manages Individual Lightning Lanes but not that it buys them." — [ropedropplanner.com comparison](https://ropedropplanner.com/wdw/lightning-lane/booking-services)

### Inferences
- The market splits cleanly: Wait Magic and Fast Forward are the only two vendors that claim to re-time an *already-purchased* Single Pass; everyone else either excludes Single Pass outright (Standby, Standby Skipper, Rope Drop Hero, Park Concierge), claims only vague "management" (LaneSkip), or is silent (PixieQueue).
- Fast Forward's "If Disney asks for payment to change the time, Fast Forward stops" plus its "Unsupported · Disney does not offer time changes for this pass" status is the strongest public evidence that **Single Pass change-offers are not always free time-swaps** — Disney can answer with a paid/checkout-style offer (price-difference re-purchase), which a naive "cast it as Multi Pass and changeOfferTime" implementation would likely mishandle. This directly parallels AutoLL-3's anticipated-problem space.
- Fast Forward is the only vendor whose Single Pass modification runs on the *guest's own* Disney account (server-side password login), which is architecturally the closest published analogue to AutoLL-3's own-account model; Wait Magic's runs through an F&F agent account.
- No vendor publishes the endpoint, request shape, or error behavior (410 or otherwise) for Single Pass modification; Fast Forward's "Disney's answers are shown word for word" implies it surfaces Disney error messages but doesn't print them.

### Gaps
- No customer-verified report of Fast Forward actually moving a Single Pass was found (only its marketing claims); no reports of its paid-offer stop behavior in the wild were found either.
- LaneSkip's "manage Individual Lightning Lanes" was never resolved: no LaneSkip material says whether it buys, re-times, or merely alerts on Single Pass/ILL.
- PixieQueue: no FAQ detail on Single Pass found; may simply not exist in its product scope.
- Whether Wait Magic's Single Pass modify ever hits a paid offer is undocumented by Thrill Data.

## Key Question 3: Community discussion (Reddit, TouringPlans, theDIBB, WDWMAGIC) about changing Single Pass times outside Disney's app

### Takeaway
The community material found is overwhelmingly about modifying Single Pass **inside the MDE app** (which is clearly possible in 2025–2026, before the trip and on park day, until the window starts). Nothing was found — on Reddit, TouringPlans, theDIBB, or WDWMAGIC — documenting anyone changing a Single Pass time through a third-party tool outside Disney's app, and nothing documents the API behavior (e.g., 410 responses) of such an attempt. The one concrete tool-level customer datapoint is the TouringPlans Wait Magic "GotG LLSP" modify report.

### Cited Findings

**In-app Single Pass modification is a well-trodden community topic (rules discussed in Key Question 4):**
- WDWMAGIC forum thread "Some annoyances about the new system" (Jul 24–25, 2024 — launch era, marked older): users were initially confused about post-payment time modification; one reported "will not let me change times by hour after paying. Only giving me 'earliest available time'"; others confirmed "You can modify your times at any time, whether in advance or on the day" via Future Plans → Modify. Shows the in-app modify path existed from launch but was initially misread as limited. — [forums.wdwmagic.com thread 984306](https://forums.wdwmagic.com/threads/some-annoyances-about-the-new-system.984306/)
- TouringPlans "The Lightning Lane Thread! All WDW Info Here" (lead post last updated Aug 29, 2026) documents LLSP modification as a standard rule (details in Key Question 4). — [forum.touringplans.com/t/100342](https://forum.touringplans.com/t/the-lightning-lane-thread-all-wdw-info-here/100342)
- TouringPlans blog "How to Use Lightning Lane Multi Pass" (published Jul 26, 2024; last updated Nov 1, 2025) walks through "Modifying a Lightning Lane Single Pass" in-app: "you'll only be able to modify if there is availability… you'll need to pay the difference if your new selection costs more… if your new selection is cheaper you do not get a refund." — [touringplans.com blog](https://touringplans.com/blog/how-to-use-lightning-lane-pass-disney-world-guide-faq-llmp-llsp/)

**Tool-outside-the-app discussion:**
- The only tool-related community evidence found: the Wait Magic vs Standby Skipper TouringPlans thread where a user reports Wait Magic modifying "a couple LLMPs over four days and a GotG LLSP" (Oct 2025), and a Dec 2025 user reporting Wait Magic "had to limit some searches due to the 'recent' changes disney made" (the Nov 2025 MDE/Akamai disruption wave — not Single Pass-specific). — [forum.touringplans.com/t/105515](https://forum.touringplans.com/t/standby-skipper-vs-thrill-data-wait-magic/105515); [forum.touringplans.com/t/107162](https://forum.touringplans.com/t/can-someone-explain-wait-magic-to-me/107162) (both captured via prior AutoLL-3 notes and this session's searches)
- Searches across Reddit (r/WaltDisneyWorld, r/DisneyPlanning), theDIBB, and WDWMAGIC surfaced **no thread** about changing a Single Pass return time with a third-party tool, about Single Pass modification rules beyond the in-app flow, or about any tool attempting it. (Absence of results across several query phrasings; noted as a real gap, not evidence of absence.)
- Thrill Data's own community forum carries the Single Pass questions (topics 343 and 507, quoted in Key Question 1), which suggests customer interest in Single Pass automation is real but concentrated in Thrill Data's own forum rather than the general Disney forums.

### Inferences
- The community question in 2025–2026 is "how do I modify my Single Pass in the app," not "can a tool do it for me" — consistent with only two vendors (Wait Magic, Fast Forward) publicly touching Single Pass modification and neither generating visible forum chatter about it.
- Nobody has published the raw API behavior of a Single Pass modify attempt (status codes, offer shapes, payment branches), which is exactly the gap AutoLL-3's manual probe is meant to fill.

### Gaps
- No Reddit/theDIBB/WDWMAGIC thread found specifically on Single Pass time changes via third-party tools, or on in-app Single Pass modification quirks in 2026 beyond the general rules.
- No community report of a Single Pass modify API returning 410 (or any specific error) was found anywhere.
- Search coverage of Reddit was via web-search snippets; a direct subreddit search was not performed.

## Key Question 4: The RULES as understood — when can a Single Pass time be changed, in-app, by whom, and any suggested API path?

### Takeaway
Disney's published rules (and consistent community/vendor understanding through late 2026) are: a purchased Single Pass arrival window **can** be modified in the MDE app — in advance of the trip and on park day — subject to availability, up until the start of the arrival window (park/date changes until the first tap-in of the day), sometimes requiring payment of a price difference, and never after redemption; it is nonrefundable and nontransferable to other guests. No source names an API path for it; the only mechanics hints are Fast Forward's offer-based "asks Disney for an earlier time… takes it when it appears" description (with a documented paid-offer branch) and Wait Magic's "Disney confirms the final time" caveat.

### Cited Findings

**Disney's own published rules (primary):**
- "Single Pass: For Lightning Lane Single Pass, use the app to view your selected experience and arrival window, **or modify the arrival window (subject to availability)**." — [Disney World FAQ: Tracking Lightning Lane Passes and Available Experiences](https://disneyworld.disney.go.com/faq/lightning-lane-passes/track-available-experiences/)
- "After I purchase Lightning Lane passes, where can I view and/or modify my selections? … Change your selected park and/or date in advance (subject to availability)—up until the moment you redeem your first Lightning Lane selection of the day. **Change each selected experience and/or arrival window in advance (subject to availability)—up until the start of the arrival window.** Note: Lightning Lane passes are nonrefundable and nontransferable." — [Disney World FAQ: Viewing & Modifying Lightning Lane Pass Selections](https://disneyworld.disney.go.com/faq/lightning-lane-passes/modify-selections/)

**planDisney (Disney's official Q&A; answers span 2024–2026):**
- Dec 2, 2025 answer: guest should "try to modify the return time for your current Lightning Lane Single Passes… (pending availability)"; exact in-app path: "click the 3 lines… click Lightning Lane passes, then scroll down to find your Lightning Lane Single Pass. Click on that pass, then click **Modify Plan**… **You can try to modify your Lightning Lanes at any time leading up to your trip and on your park day, pending availability.**" — [plandisney.disney.go.com question 626928](https://plandisney.disney.go.com/question/bought-single-ll-mine-train-husband-daughter-add-son-626928/)
- Apr 1, 2026 answer: "If that timeframe doesn't end up working with your plans, you can modify the return time pending availability"; also confirms up to 2 Single Passes per park day. — [plandisney question 635448](https://plandisney.disney.go.com/question/long-single-lightening-lane-pass-good-635448/)
- Sep 19, 2024 answer (older): "you can modify your Lightning Lane Single Pass for a different date, time and even park (subject to availability)… you'll need to pay the additional cost if there is one and… you forfeit the price difference if it happens to be less." — [plandisney question 589187](https://plandisney.disney.go.com/question/purchase-single-pass-lightening-lane-one-park-certain-589187/)
- Aug 18, 2024 answer (older): Single Pass can be modified/moved to a different day "pending availability." — [plandisney question 586039](https://plandisney.disney.go.com/question/reserved-single-lightening-lane-pass-modified-moved-586039/)
- Nov 6, 2024 answer (older): modify can change "your party, change the date, pick a new time, or pick a new experience." — [plandisney question 593535](https://plandisney.disney.go.com/question/single-lighting-lane-pass-today-hollywood-studios-rain-593535/)

**Community/vendor rule summaries:**
- TouringPlans mega-thread (updated Aug 29, 2026), LLSP Rule 8: "Modifications — You may modify an LLSP to a different park, attraction, arrival window, or even date(!). Guests must pay the difference in price if the new selection costs more (no automatic refunds if the price is lower)." Rule 9: "You can not reassign the LLSP to a different individual." — [forum.touringplans.com/t/100342](https://forum.touringplans.com/t/the-lightning-lane-thread-all-wdw-info-here/100342)
- WDWMAGIC guide (last updated Jan 21, 2025): same modify rules — park/date until first redemption of the day; experience/arrival window "up until the start of the arrival window." — [wdwmagic.com guide](https://www.wdwmagic.com/other/disney-genie/news/25jun2024-guide-and-faq-to-disney-worlds-lightning-lane-multi-and-single-passes.htm)
- Ziggy Knows Disney (Nov 14, 2026): "Modify a Single Pass arrival window when another time is available"; passes "nonrefundable and nontransferable"; notes a third product now exists ("Premier Pass") tracked by the app. — [ziggyknowsdisney.com](https://ziggyknowsdisney.com/lightning-lane-disney-world/)
- Undercovertourist (Dec 20, 2026) tested the rule and reported the app let them "modify a Multi Pass selection during the arrival window but before scanning in" (Multi Pass observation; suggests the effective cutoff can be looser than the published rule in practice). — [undercovertourist.com blog](https://www.undercovertourist.com/blog/disney-world-lightning-lane/)
- Rope Drop Hero rules guide (rules checked Dec 31, 2026): "Changing a Single Pass — You can change the arrival window in the My Disney Experience app, subject to availability." — [ropedrophero.com/guides/lightning-lane/modify](https://ropedrophero.com/guides/lightning-lane/modify/)

**Payment nuance (most relevant to AutoLL-3's implementation risk):**
- Fast Forward documents that Disney's answer to a Single Pass time-change request is not always a free re-time: "If Disney asks for payment to change the time, Fast Forward stops and tells you" and "The only offer Disney had was a paid one, usually a Single Pass." — [mickeyalerts.com/how-fast-forward-works](https://mickeyalerts.com/how-fast-forward-works)
- The price-difference rule (TouringPlans Rule 8; planDisney Sep 2024) explains why: moving a Single Pass can land on a differently-priced selection, and Disney's flow then demands payment rather than a simple time swap.
- Wait Magic: "For Single Pass changes, Disney confirms the final time, and in rare cases it may differ from the time Wait Magic selected." — [thrill-data.com/waitmagic/guides/plan-your-park-day](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day)

**API path:**
- No source (Disney, any vendor, any forum) names an endpoint, request payload, or error code for Single Pass modification. The closest mechanics descriptions: Fast Forward "asks Disney for a return time for your own party and takes a time that fits in that same step" (offer-then-take pattern) applied to Single Passes with "the same ride and the same guests"; Wait Magic modifies Single Pass "the same way a Modify Booking search changes a Multi Pass Lightning Lane." Neither states the endpoint. — [mickeyalerts.com/how-fast-forward-works](https://mickeyalerts.com/how-fast-forward-works); [thrill-data.com/waitmagic/guides/plan-your-park-day](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day)

**Who can do it:**
- In-app: the guest (or whoever holds the MDE plan) — planDisney answers address the guest directly; Guest Experience Team cast members can sometimes help ("you could speak with a Cast Member on the Guest Experience Team" — [plandisney 626928](https://plandisney.disney.go.com/question/bought-single-ll-mine-train-husband-daughter-add-son-626928/)).
- Via F&F: Wait Magic's Thrill Data agent modifies guests' Single Passes through the F&F connection (requires plan sharing "view all of your resorts and tickets"), which demonstrates an F&F friend *can* effect Single Pass time changes — the only public evidence on that point. — [thrill-data.com/waitmagic/guides/plan-your-park-day](https://www.thrill-data.com/waitmagic/guides/plan-your-park-day)
- No source says the guest must be in the park to modify a Single Pass; Disney's rule text and planDisney both allow modification "in advance," and Wait Magic's pre-booking Single Pass searches corroborate that.

### Inferences
- The published rule ("up until the start of the arrival window") plus Wait Magic's pause-on-"already redeemed" behavior means AutoLL-3's Single Pass modify loop should treat a redeemed/tapped-in pass as terminal — matching both vendors' behavior.
- The Single Pass change flow is plausibly *not* the same free "changeOfferTime" the Multi Pass path uses: Fast Forward's paid-offer stop and the price-difference rule suggest Disney's Single Pass modification can resolve into a purchase/checkout-style offer. If AutoLL-3 casts a Single Pass booking as Multi Pass and calls the MP modify path, the most likely real-world failure modes are (a) Disney returning a paid/checkout offer the code can't complete, (b) Disney returning a different final time than requested (Wait Magic's caveat), or (c) a hard rejection (the anticipated 410) for offer shapes the MP path doesn't recognize. No public source confirms which — the manual probe is the way to find out.
- "Same-day only" is a misconception the community material does not support: modification is allowed in advance (days before the trip) through the start of the arrival window, per Disney's FAQ, planDisney (Dec 2025), TouringPlans (Aug 2026), and both modifying vendors.

### Gaps
- No source documents whether Disney's *website* (vs app) exposes Single Pass modification, or whether the web API differs.
- The effective cutoff behavior (published "start of the arrival window" vs Undercovertourist's observation of in-window modification for Multi Pass) was not tested for Single Pass specifically.
- Whether an F&F friend who is *not* on the Single Pass booking can modify it (e.g., to add a guest — the planDisney Mine Train question shows adding a party member required cancel-and-rebook or buying a second pass) is not cleanly documented; the Dec 2025 planDisney answer implies adding a guest to an existing 3-person booking isn't a modify action.
- No documentation of what Disney returns when a Single Pass modify is attempted after the window starts or after redemption (error text/code unknown).
## User confirmation (2027-01-01, direct)

Kevin uses Wait Magic and confirms it **does modify Single Lightning Lanes** in
practice — upgrading the single TouringPlans anecdote (Oct 2025, GotG LLSP) to
first-hand, current-user evidence. Follow-up answers from Kevin (2027-01-01):

- **Payment step: no.** None of his Wait Magic Single Pass modifications has
  ever involved a payment step or price difference.
- **Pre-trip: not sure.** He has not established whether what he has seen ran
  against a future date or day-of.

So the capability is confirmed from the guest side, and the price-difference
checkout branch (Fast Forward's stop condition, Disney's charged-difference
rule) has apparently never fired in his usage — either his rides never carried
a difference, or Wait Magic's flow does not reach the checkout branch at all.
