# Storefront search

Run npm run dev in client. Try /search?q=wireless, /search?q=hedphones, /search?q=white+cotton+M and /search?q=lamp&maxPrice=1000. A blank query opens discovery links. The search page shares the lazy catalog listing, relevance-aware SKU evaluation, sorting, chips, pagination and view preferences. Changing a term starts a new search. Clearing filters retains q. Canonicals use the current origin and query, with noindex for internal search.

## Search index and relevance

- The MSW layer reads catalogRows on each request. Only available variants of public records enter the matcher. The tokenizer caches up to 1,600 normalized documents keyed by searchable content. A document must still pass current eligibility before it can score. No persisted copy of the product catalog is used.
- Normalization uses NFKC and Unicode word boundaries. Public product codes and SKU codes are exact references with optional separators. This mock treats catalog codes and tags as public search keys. They are never included as administrative records in suggestions. Review which identifiers are public when introducing real seller data.
- All deduplicated terms must match the same SKU and its product. Exact names and identifiers score 1200. Whole title phrases gain 500 and title prefixes gain 300. The mean of the best token scores uses title 90, brand/category/store 68, tags 56, public searchable, variant or filterable specifications 44 and descriptions 24. Prefix matches lose eight points. Synonyms score 18. A single substitution, insertion, deletion or adjacent transposition scores 10 only for alphabetic words of at least five letters. Slug breaks ties. Explicit sort choices override relevance.
- Update ranking.ts to adjust synonym groups or field weights. model.ts contains the 120-character limit, 300 ms debounce, group limits and history/analytics windows. A one-character term can be submitted. Autocomplete requires two normalized characters.

## API and privacy

GET /api/storefront/catalog/listing?q=... returns the Phase 04 response plus search metadata. GET /api/storefront/search/suggestions?q=... returns limited public matches. GET /api/storefront/search/trending returns eligible frequently submitted catalog terms or suggested categories. Corrections and related searches travel with the listing. Product suggestions open the product details page. Category and brand suggestions navigate directly.

The last eight submissions are stored on the current device, scoped to guest or the current customer. Clear or remove them from the empty search field. Browser storage is visible to anyone with local access. Avoid entering sensitive data. There is no server sync or merge on sign-in.

POST /api/storefront/search/events uses the local mock event log. Only allowlisted public catalog titles, categories and brands survive as normalized terms. Other events contribute anonymous counts. No customer identity is required. Do Not Track and Global Privacy Control suppress event calls. The latest 500 events are retained. analytics() derives counts over 30 days, including suggestions leading to searches divided by submissions. Trending requires three submissions of an eligible label and only reflects this browser. No revenue attribution, admin reports UI or external analytics is implemented.

## Verification

Run node src/mocks/search-check.mjs and node src/mocks/storefront-check.mjs from client. Live browser QA should cover typing, keyboard selection, dismissal, history removal, focus restoration, the mobile keyboard and browser navigation. Use synthetic data in a separate profile for manual persistence tests.
