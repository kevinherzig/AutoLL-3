# Single Pass time change — planning/experiences API surface

Research date: 2026-01-01 (subagent notes for report writer). Primary evidence: decompiled
source of the My Disney Experience Android app (`com.disney.wdw.android` 8.26.1) published in
swyftos/disney-parks-apis, plus Disney/planDisney pages. All app-source findings below are
static decompilation (marked 🔵 by that repo), not live network captures; the repo itself
warns "A DEX string proves that a path is embedded in the app; it proves neither its
production base URL, nor its HTTP method" — [WDW_API_SPEC.md](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_API_SPEC.md).

## What swyftos/disney-parks-apis and similar reverse-engineered docs say about the planning/experiences endpoints, offerTypes, and Single Pass

### Takeaway
The app contains two entirely separate endpoint families — `flex` (Multi Pass) and
`individuals` (Single Pass) — each with its own modify endpoints, and a shared "planning"
request-model family whose `offerType` enum is `{ FLEX, INDIVIDUAL }`. "STANDARD" never
appears as an offerType in any app request model; it is the itinerary item's `kind`, a
different field from a different service.

### Cited Findings

- swyftos/disney-parks-apis documents the WDW app (Android 8.26.1, with a runtime-verified
  companion pass on 8.27.1 dated 2026-12-10) and publishes the decompiled Java as data under
  `parks/wdw/app/src/main/java/`. — [repo README](https://github.com/swyftos/disney-parks-apis),
  [WDW_API_SPEC.md](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_API_SPEC.md)

- **Multi Pass (flex) endpoints embedded in the APK**, module `com.disney.wdpro.ma.orion.services.ea.client.*`:
  - `POST api/v2/products/flex/offers` (`CreateFlexOfferV2Controller`)
  - `POST api/v1/products/modifications/flex/offers` (`CreateModificationFlexOfferController`)
  - `POST api/v2/products/modifications/flex/bookings` (`CreateModificationFlexBookingV2Controller`)
  - `DELETE api/v1/products/flex/offers/{id}` (`DeleteFlexOfferController`)
  — [WDW_APP_INTERNALS.md §3.2](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_APP_INTERNALS.md); endpoint strings verified in
  `app/src/main/java/com/disney/wdpro/ma/orion/services/ea/client/flex/CreateModificationFlexOfferController.java` and `.../flexv2/CreateModificationFlexBookingV2Controller.java`

- **Single Pass (individuals) endpoints embedded in the APK**, module `...ea.client.individuals*`:
  - `POST api/v2/products/individuals/offers` (`CreateIndividualOfferController`)
  - `GET api/v1/products/individuals/{productId}/times` (`GetIndividualAvailableTimesController`)
  - `POST api/v1/baskets` → `POST api/v1/products/individuals/orders` → `POST api/v1/products/individuals/bookings`
    (`CreateIndividualBookingRequestBody{basketId, orderId, paymentClientId, paymentSessionToken}`)
  - **Modification family:** `POST api/v1/products/modifications/individuals/offers`,
    `POST api/v1/products/modifications/individuals/times`,
    `POST api/v1/products/modifications/individuals/bookings`,
    `GET api/v1/products/modifications/individuals/{productId}/times/{selectedDateTime}/eligibility`
  — [WDW_APP_INTERNALS.md §3.3](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_APP_INTERNALS.md); endpoint strings verified verbatim in
  `CreateModificationIndividualOfferController.java`, `GetModificationIndividualAvailableTimesController.java`,
  `CreateModificationIndividualBookingController.java`,
  `GetIndividualModificationTimeSelectionEligibilityController.java` (all POST except the last, which is a GET eligibility check)

- The app's own Single Pass **modification-offer request body**
  (`CreateIndividualModificationOfferRequestBody`) is
  `{ date, experienceId, guestIds, ineligibleGuests, modificationType, parkId, primaryGuestId, productId, selectedTime }`
  with `modificationType` an enum of `{ TIME, EXPERIENCE }` (the flex booking body uses the
  same enum). There is **no offerType field** in the individuals modification body. — verified in
  `.../ea/models/response/CreateIndividualModificationOfferRequestBody.java` and
  `.../ea/models/response/CreateModificationFlexBookingRequestBodyV2.java` (same APK, decompiled)

- The app's **modification-booking request body for Single Pass**
  (`CreateModificationIndividualBookingRequestBody`) is
  `{ date, existingEntitlements: EntitlementBody[], guestIdsToExclude, modificationType, offerId }`.
  — verified in `.../ea/models/CreateModificationIndividualBookingRequestBody.java`

- **The "planning" request-model family shares one offerType enum with two values.** Four models
  in `com.disney.wdpro.ma.orion.services.ea.models` each define a nested
  `enum OfferType { INDIVIDUAL, FLEX }`: `PlanningOfferAlternateTimesRequest`,
  `PlanningModifyOfferAlternateTimesRequest`, `PlanningModifyOfferAlternateTimesFulfillRequest`,
  `PlanningModifyPurchaseOfferAlternateTimesFulfillRequest`. **No occurrence of "STANDARD" as an
  offerType exists in these models.** — verified in the decompiled sources under
  `parks/wdw/app/src/main/java/com/disney/wdpro/ma/orion/services/ea/models/`

- These planning models' field sets match AutoLL's requests field-for-field:
  `PlanningModifyOfferAlternateTimesRequest` = `{ date, parkId, offerSetIds, offerId, offerType,
  experienceId, experienceIdsToIgnore, guestIds }` — identical to AutoLL's
  `/ea-vas/planning/api/v1/experiences/mod/offerset/times` body;
  `PlanningModifyOfferAlternateTimesFulfillRequest` = `{ date, targetSlot, offerSetId, offerId,
  offerType, parkId, guestIds, orderDetails, experienceIdsToIgnore }` — identical to AutoLL's
  `.../offerset/times/fulfill` body (which adds `targetSlot { startTime, endTime }`);
  `CreatePlanningEntitlementsRequest` = `{ offerSetId, orderGuestDetails }` and
  `PlanningModifyExperienceBookingRequest` = `{ eligibleGuestsEntitlements, offerSetId }` —
  identical to AutoLL's `/experiences/entitlements/book` and `/experiences/mod/entitlements/book`
  bodies. — verified in the same decompiled directory; cross-checked against
  `src/api/ll/wdw.ts` in /Users/kevin/claude/autoll3

- **Payment/checkout paths encode the same split:** `planning/api/v1/purchase/mod/gll/orders/checkout/{initialize,fulfill}`
  (GLL = Genie+/Multi Pass) and `planning/api/v1/purchase/mod/ill/orders/checkout/{initialize,fulfill}`
  (ILL = Individual/Single Pass), plus `planning/api/v1/purchase/orders/checkout/...` and
  `.../ultimate/...` (Premier). — [WDW_API_SPEC.md payment family](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_API_SPEC.md);
  endpoint strings verified in `.../ea/client/planningpurchasemodificationgll/` and
  `.../planningpurchasemodificationill/ModifyPurchase{Initialize,Fulfill}CheckoutController.java`

- Internal terminology corroborates the split: the app's Room persistence has
  `FlexEntitlement`, `LineEntitlement`, and `PremiumEntitlement` DAOs; its `ItineraryType` enum
  contains `FLEX_ENTITLEMENT` and `LINE_ENTITLEMENT_ITINERARY_TYPE`; the my-plans UI carries
  `FLEX_POLICY_TYPE` and `INDIVIDUAL_POLICY_TYPE = "INDIVIDUAL"` constants. — verified in
  `WDW_APP_INTERNALS.md` §4.1 (Room databases table), `ItineraryType`, and
  `com/disney/wdpro/my_plans_ui/manager/EADetailsManagerImpl.java`

- No public OpenAPI/collection documents the JSON bodies of these endpoints; the swyftos spec
  marks method/base-URL/response mapping as inference-level (🔵) and says mutation paths were
  "never executed". — [WDW_API_SPEC.md](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/WDW_API_SPEC.md),
  [docs/04-transactional-rest.md](https://github.com/swyftos/disney-parks-apis/blob/main/parks/wdw/docs/04-transactional-rest.md)

### Inferences
- AutoLL's `ea-vas/planning/api/v1/experiences/...` path prefix is the gateway form of the same
  "planning"/EA-VAS service the app calls; the app-side module is literally named
  `OrionVASEaApiClient` ("orion-ea-services_release"), and the planning checkout paths
  (`planning/api/v1/purchase/...`) share the `planning/api/v1` root with AutoLL's
  `ea-vas/planning/api/v1/experiences`. The `ea-vas` gateway prefix itself does not appear in the
  decompiled app source (the app resolves a `MAServicesBaseUrl` whose production value is not
  published), so the mapping is inferred, not captured.
- Because four planning request models carry `OfferType { FLEX, INDIVIDUAL }`, the planning
  offerset family (the family AutoLL uses) most plausibly accepts `offerType: 'INDIVIDUAL'` for
  Single Pass items — the app bundles Single Pass into the same offerset/alternate-times
  machinery rather than treating it as a foreign entitlement. Whether the wire value is
  literally `"INDIVIDUAL"` (Kotlin enum default serialization) and whether a STANDARD itinerary
  entitlement is accepted there is unverified.
- The itinerary `kind: STANDARD` (seen by AutoLL from `/plan/wdp/api/v1/itinerary-items/...`)
  and the planning `offerType` are different vocabularies from different services; nothing
  found publicly maps STANDARD→INDIVIDUAL explicitly. The mapping is inferred from the
  flex/individuals ↔ FLEX/STANDARD symmetry everywhere else in the stack.

### Gaps
- No public capture shows which of the two surfaces (the `products/modifications/individuals/*`
  family vs. the planning offerset family with `offerType: INDIVIDUAL`) the current app actually
  calls for a Single Pass time change; both exist in the same APK. The runtime-verified companion
  docs in swyftos (`parks/wdw/docs/`) cover architecture and Couchbase data, not these endpoints.
- The production base URL behind the app's EA client (`MAServicesBaseUrl`) is not published, so
  the full public URL of each endpoint (and hence whether `ea-vas` is the same route) is unknown.

## Any MITM captures / Postman collections / blogs / Gists showing the app's actual requests for a Single Pass time change

### Takeaway
No published MITM capture, HAR, Postman collection, or blog post of the MDE app's Single Pass
modify requests was found. The only public artifact set covering these endpoints is static
decompilation (swyftos/disney-parks-apis). The in-app *flow* is documented by fan walkthroughs
(Modify Plan screen), but not the wire format.

### Cited Findings
- GitHub code search for `"ea-vas/planning"` returns 10 files, all in the bg1/AutoLL lineage
  (joelface/bg1, mbs1234/AutoLL-3, Jxntt/Disney, iz0mb/bg1-autobook) — none is a capture.
  — [GitHub code search](https://github.com/search?q=%22ea-vas%2Fplanning%22&type=code)
- GitHub code search for `"products/modifications/individuals"` returns 0 hits outside
  documentation — no public client or capture uses the app's Single Pass mod paths.
  — [GitHub code search](https://github.com/search?q=%22products%2Fmodifications%2Findividuals%22&type=code)
- WDW Prep School's walkthrough (published 2024-07-24) documents the in-app modify UX: after
  purchase, "you can modify the time and the experience. Youcannot change the members of the
  party," via a Modify Selection screen with dynamic availability and a 5-minute save window.
  Screenshots, not network traces. — [wdwprepschool.com](https://wdwprepschool.com/buy-modify-lightning-lane-passes)
- planDisney (Dec 2025) walks the same UI for Single Pass: Lightning Lane passes tile → the
  Single Pass → "Modify Plan" → choose new time; also notes Guest Experience Team/Cast Members
  can help. — [planDisney](https://plandisney.disney.go.com/question/bought-single-ll-mine-train-husband-daughter-add-son-626928)

### Inferences
- Since the app ships both a dedicated `modifications/individuals` client family and planning
  models with `OfferType.INDIVIDUAL`, a capture would be needed to know which one the 2026 app
  exercises for a same-attraction time change. Absent a capture, either is defensible.

### Gaps
- No MITM capture of a Single Pass modify (request or response bodies) exists publicly.
- No error-message text recorded anywhere for mis-typed Single Pass modify requests.

## Do other public projects calling the ea-vas planning API handle Single Pass anywhere?

### Takeaway
No. Every public project that calls `ea-vas/planning` is in the bg1/AutoLL line, and all of
them hardcode `offerType: 'FLEX'` and never touch a STANDARD/individual entitlement in booking,
modify, or cancel. One commercial tool states outright that it can't modify booked LLs and
can't book Single Pass at all.

### Cited Findings
- The 10 code-search hits for `"ea-vas/planning"` are: `joelface/bg1` (`src/api/ll/wdw.ts`,
  `ll.test.ts`), `mbs1234/AutoLL-3` (`src/api/ll/wdw.ts`, `docs/PLAN.md`, `ll.test.ts`,
  `ll.contract.test.ts`), `Jxntt/Disney` (fork; same files), `iz0mb/bg1-autobook` (same files).
  In all of them the modify path hardcodes `offerType: 'FLEX'` (this repo: `src/api/ll/wdw.ts`
  lines 56/82/443/464/475). — [GitHub code search](https://github.com/search?q=%22ea-vas%2Fplanning%22&type=code);
  local file inspection
- AutoLL's own docs describe Single Pass attractions as having "no `flex` block" in resort data
  and the product as Multi-Pass-only for autopilot purposes. — `docs/PLAN.md` line ~800 in this repo
- StandbySkipper FAQ: "we don't (and can't) modify booked LLs" and no Single Pass booking.
  — [standbyskipper.com/faq](https://standbyskipper.com/faq) (also recorded in this repo's
  `research_notes/Lightning Lane auto booking vendors/technical_mechanics.md`)

### Inferences
- The bg1 lineage inherited the FLEX-only shape from upstream; nobody has publicly exercised the
  INDIVIDUAL/STANDARD side of this API, so AutoLL would be first-mover if it adds Single Pass
  modify through the planning endpoints.

### Gaps
- Whether any private/unpublished tooling handles Single Pass through these endpoints is unknown.

## Evidence about what Disney returns when POSTing the Multi Pass mod-offer request with a Single Pass (STANDARD) entitlement

### Takeaway
None found. There is no public record — capture, issue, blog, or forum post — of the response
(410/400/403/offer) to sending a Single Pass entitlement through the FLEX mod-offerset flow.
The closest evidence is structural: the app never mixes the two, and its planning models
suggest Single Pass belongs under `offerType: 'INDIVIDUAL'`, not FLEX.

### Cited Findings
- No GitHub issue in joelface/bg1 mentions "single pass" (issue search returned zero results).
  — [gh search issues](https://github.com/joelface/bg1/issues) (queried 2027-01-01)
- The bg1 breakage history (issue #25, Akamai bot manager, restored Dec 2025 via
  `x-acf-sensor-data` + `x-app-id`) is documented in this repo's FORK.md, but only for FLEX
  booking; no recorded single-pass or wrong-entitlement errors. — `FORK.md` in this repo
- Structural evidence (from the previous two sections): the app keeps Single Pass entirely on
  `individuals` paths, and its planning alternate-times models enumerate `INDIVIDUAL` alongside
  `FLEX` — no evidence any client sends a STANDARD/FLEX-mismatched payload.

### Inferences
- If AutoLL POSTs `/ea-vas/planning/api/v1/experiences/mod/offerset/generate` with
  `offerType: 'FLEX'` and a STANDARD entitlement's ids, the most likely outcomes are a 4xx
  (entitlement not eligible for a flex offer) or an empty/`FailedOffer`-style response — but
  this is pure inference; nothing published confirms a specific status.
- A more plausible design, given the app's models, is that Single Pass time changes ride the
  same offerset endpoints with `offerType: 'INDIVIDUAL'` (models exist:
  `PlanningModifyOfferAlternateTimesRequest` with the INDIVIDUAL enum value) — or, per the app's
  dedicated client family, `products/modifications/individuals/*`. Both routes are unverified
  against live Disney.

### Gaps
- No recorded HTTP status or error text for a FLEX-mod-offer with a STANDARD entitlement.
- No capture distinguishing the two candidate Single Pass modify routes.

## Baseline: does the current MDE app (2026) allow changing the time of a purchased Single Pass, and under what rules?

### Takeaway
Yes — documented consistently by Disney, Disney's travel-center partners, and planDisney
through late 2025: a purchased Single Pass can be modified in the MDE app for a new arrival
window (and even date/park), subject to availability, up until the start of the arrival window;
price differences are charged but not refunded.

### Cited Findings
- Disney's official Lightning Lane Passes page: guests can "Modify Your Plans" via the app —
  "Change your selected park and/or date in advance (subject to availability) — up until the
  moment you redeem your first Lightning Lane selection of the day. Change each selected
  experience and/or arrival window in advance (subject to availability) — up until the start of
  the arrival window." — [disneyworld.disney.go.com/lightning-lane-passes](https://disneyworld.disney.go.com/lightning-lane-passes) (retrieved 2027-01-01; page reflects post-2024 rules)
- Disney Travel Center partner page (current): "Single Pass: For Lightning Lane Single Pass, use
  the app to view your selected experience and arrival window, or **modify the arrival window
  (subject to availability)**." — [disneytravelcenter.com Lightning Lane Passes info page](https://www.disneytravelcenter.com/MIN-000000000040549/sites++walt-disney-world++more-information++lightning-lane-passes++lightning-lane-passes)
- planDisney (Aug 2024): "yes, you are able to modify your Lightning Lane Single Pass pending
  availability… tap on the Lightning Lane Passes section… look for a hyperlink to modify your
  selection." — [planDisney #586039](https://plandisney.disney.go.com/question/reserved-single-lightening-lane-pass-modified-moved-586039)
- planDisney (Sep 2024): a Single Pass can be modified "for a different date, time and even park
  (subject to availability)… you'll need to pay the additional cost if there is one and
  …forfeit the price difference if it happens to be less." — [planDisney #589187](https://plandisney.disney.go.com/question/purchase-single-pass-lightening-lane-one-park-certain-589187)
- planDisney (Nov 2024): modifying to another date works "as long as return windows are
  available on the new date" and the new date is within the eligible booking window; outside
  that range, contact a Cast Member. — [planDisney #594732](https://plandisney.disney.go.com/question/change-trip-week-few-months-already-purchased-lightening-594732)
- planDisney (Mar 2025): "You can modify a Lightning Lane Single or Multi Pass selection for a
  new time and, with a Multi Pass, a new experience" — i.e., Single Pass modify is time (and
  per other answers, date/park), not experience. — [planDisney #606856](https://plandisney.disney.go.com/question/multiple-linked-users-modify-lightning-lanes-modifying-606856)
- planDisney (Dec 2025): "click Lightning Lane passes, then scroll down to find your Lightning
  Lane Single Pass. Click on that pass, then click Modify Plan… You can try to modify your
  Lightning Lanes at any time leading up to your trip and on your park day, pending
  availability." — [planDisney #626928](https://plandisney.disney.go.com/question/bought-single-ll-mine-train-husband-daughter-add-son-626928)
- App-model corroboration (decompiled 8.26.1, see section 1): the Single Pass modification body
  carries `modificationType: TIME | EXPERIENCE` and existing entitlements — the app's data model
  supports entitlement-carrying modifications for Single Pass. The existence of a
  `planning/api/v1/purchase/mod/ill/orders/checkout/*` (ILL) flow corroborates that Single Pass
  modifications which cross a price difference go through a purchase/checkout step.

### Inferences
- The 2025 planDisney answers plus the official page describe the same rules still posted on
  Disney's site as of this retrieval (Jan 2027), so the capability almost certainly persists
  into 2026; no 2026-specific walkthrough of Single Pass modify was found to confirm no rule
  changes were made in late 2026.
- "Same day only?" — No: sources consistently allow advance modification (days ahead, up to the
  booking window) as well as day-of, all subject to availability; the only hard cutoffs are the
  start of the arrival window (for time changes) and first-redemption (for park/date changes).

### Gaps
- No 2026-dated source explicitly re-confirms Single Pass modify rules (closest: Dec 2025
  planDisney answer and Disney's current official page).
- Whether Disney changed the mod/ill checkout behavior (e.g., price-difference handling) during
  2026 is undocumented publicly.