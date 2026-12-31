# Location browsing

The map uses approximate Washington ZIP-area points and simplified Census state boundaries. It does not collect exact pickup addresses or browser geolocation, and does not require external map tiles. Distances are straight-line approximations. Groups represent nearby ZIP centers; the map displays the current page of public listings.

The local test `tests/browse-browser.test.mjs` uses a mock feed and creates no hosted data. After building, set BROWSER_TEST_SSR_ONLY=true to validate rendered map clusters and radius filtering. A working Playwright/Chromium installation is required for interactive viewport tests. The SSR checks passed; interactive verification remains separate.
