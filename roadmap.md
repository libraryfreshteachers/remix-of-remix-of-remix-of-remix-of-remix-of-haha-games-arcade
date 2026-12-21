# Website import

- [x] Import the homepage and default linked-page batch; Halloween capture failed twice.
- [ ] Original-site comparison is blocked by its security verification; Halloween capture failed twice.
- [x] Correct the History, Christmas, and Winter page addresses; replace homepage and seasonal copied controls with dynamic browsing.
- [x] Check current homepage and seasonal navigation and layouts on desktop and phone. History now shows an honest empty state instead of captured cards.

# Playable game pages

- [x] Match existing cards to official exact-title distribution embeds without accounts.
- [x] Add a universal `/game/$slug` page with play, replay, fullscreen, sharing, and related games.
- [x] Verify catalog card navigation, sharing, replay, fullscreen and exit, and real Bolt Pop! Screw Puzzle playback on desktop and phone; preserve exact-title missing-game fallback.
- [ ] Full-library playback certification is not available: third-party availability varies, and restricted titles require provider permission or an authorized alternate exact-title source.

# Full JSON game catalog

- [x] Build the complete de-duplicated public-feed catalog and split it into lightweight browse, search, and game-detail shards (39,146 eligible feed games, 399 detail shards).
- [x] Replace hardcoded homepage and seasonal cards with JSON-driven, progressively rendered grids and full-catalog worker search.
- [x] Connect player pages and recommendations to the shards while preserving exact-title embeds and honest fallbacks; prefer feed-page recommendations.
- [x] Add catalog tests and verify search, next-page loading, bounded mounted cards, navigation, controls, representative playback, and desktop/phone layouts.

# Fresh Games rebrand and playback

- [x] Replace the previous brand, logo and favicon across current pages; remove the captured History cards.
- [x] Rebuild all catalog outputs from eligible feed entries only, without the 43 curated entries.
- [x] Prevent game popups and top-page redirects; provide retry and in-site alternatives for unavailable games.
- [x] Check new branding, JSON cards, seasonal navigation, failure recovery, fullscreen, and real Bolt Pop controls on desktop/phone.

# Full interface restoration
- [ ] Restore the captured header, expandable navigation, featured mosaic, category carousels, tags, guide, and footer with Fresh Games branding.
- [ ] Keep the JSON catalog, deferred category loading, full-catalog search, and existing iframe player unchanged in behavior.
- [ ] Check desktop and phone layouts, menus, search, carousel controls, category navigation, and player navigation.

# MacVG integration
- [x] Import all 450 current MacVG entries into browse, search, and detail shards without changing the layout or existing game addresses (39,596 total).
- [x] Allow only exact MacVG game URLs while retaining popup and external-navigation restrictions.
- [x] Pass 12 tests and browser checks for search, card navigation, A Dark Room interaction on desktop/phone-sized screens, and replay without external windows.
- [ ] Full MacVG playback/device certification remains unavailable: Retro Bowl canvas and Fancy Pants Ruffle rendered, but gameplay was not certified; phone layout within third-party games varies. Individual redistribution licenses were not established, so game files remain on their original host.

# Catalog browsing adjustments
- [ ] Show category totals in navigation, carousel headings, and category pages while keeping the current design.
- [ ] Automatically extend homepage discovery, category grids, and search results with bounded rendering and retry handling.
- [ ] Show full thumbnail artwork and check desktop/phone browsing, loading, and card navigation.
