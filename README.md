# The Homesteaders’ Bulletin

A responsive, mobile-first discovery and coordination bulletin for local agriculture. Buyers and sellers arrange their transactions directly; the Bulletin does not take orders, payments or commissions.

## Development

```sh
npm ci
npm run dev
npm run lint
npm run build
node --test tests/meat-estimator.test.mjs tests/guided-draft.test.mjs tests/auth-callback.test.mjs tests/ai-draft-review.test.mjs tests/ai-reply-review.test.mjs
```

Open http://localhost:3000. Supabase migrations are versioned in `supabase/migrations`. Use a separate test project for account, listing and messaging workflows. Set the application environment variables for that project, rather than using production user data. The public feed is empty without actual approved seller listings; static images are for categories only.

## Product behavior

- Browse by category, city/state, ZIP and approximate distance across the United States. Washington is the initial focus for outreach, not a posting restriction.
- Verified accounts can publish seller profiles and coordinate privately. Seller payment preferences are informational only.
- Meat Shares lists eligible live-animal ownership shares. No individual meat cuts, raw milk, wild game or companion-animal ads.
- The expandable meat-share estimator is on the Meat Shares category page, with a listing-specific calculator on eligible share detail pages. It provides estimates, not quotes or transactions.
- Wanted/ISO requests have a need-by date; listings expire and can be renewed when eligible.
- Seller-stated production practices are optional discovery filters, not certifications.
- Spring pilot priorities: agricultural livestock (with independent species and purpose filters, sex/class and per-head pricing), eggs (flock type and dozen units) and baked goods (product type, loaf/pack pricing and optional ingredients or allergen notes). Dairy is temporarily paused in browse and posting; existing data is retained.
- Moderation, reporting, rate limits and private conversation blocking support a cleaner bulletin.
- The guided drafting helper works without a paid AI service. Optional server AI drafts structured listings, asks follow-up questions, and drafts seller-controlled replies using only seller notes and a listing summary. Provider activation and external notification delivery require separate configuration. AI never auto-publishes or sends messages.

Before public launch, confirm transactional email/SMS delivery to ordinary users, designate a moderator, review the legal/policy scope and test the complete posting and messaging flows. Keep preview and production configurations separate.
