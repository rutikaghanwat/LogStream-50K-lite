# LogStream 50K (Lite)

LogStream is a browser-based inspector for a simulated stream of server messages. It starts with 50,000 records and adds 25 per second in batches while keeping the rendered log list small.

## Features and technology

- Fixed-height virtual scrolling with a maximum of 60 `.log-row` elements.
- Live streaming with pause and resume, plus sticky auto-scroll.
- Multiple severity filters, literal case-insensitive message search, highlighting, and match navigation.
- HTML5, CSS3, vanilla JavaScript, DOM APIs, `requestAnimationFrame`, and a timer. No external libraries are required.

## Run locally

Open `index.html` in a modern browser, or run `python -m http.server 8000` from this folder and visit `http://localhost:8000`. Keep `index.html`, `style.css`, `generator.js`, and `script.js` together. The generator creates local sample records and does not contact a server.

## Virtualization

`getVisibleRange()` converts `scrollTop` and the viewport height into row indices using the fixed 34-pixel row height. It adds up to five rows of overscan and limits the result to `MAX_ROWS` (60). `updateSpacer()` sets the spacer height to the full filtered count times the row height. `renderVisibleLogs()` positions the row container with `translateY(start * ROW_HEIGHT)`.

### Question 1

`renderVisibleLogs()` reuses the existing row elements by calling `bindRow()` with each new log index. It removes surplus elements before appending any needed ones. `getVisibleRange()` caps the range at 60, and the viewport has a CSS maximum height of 59 rows to accommodate a partially visible row. Resizing and zooming recalculate the range through `ResizeObserver` and scheduled rendering. The displayed node statistic counts actual `.log-row` elements.

## Streaming and following

`startLogStream()` creates one interval. `streamBatch()` adds five logs every 200 ms and updates the filtered indices incrementally. `pauseLogStream()` clears the timer and `resumeLogStream()` starts it again. Browsers may slow timers in background tabs. All records remain in memory for the session, so very long sessions use more memory.

### Question 2

`setScrollTop()` records the position set by the app. The scroll listener ignores a matching `expectedScrollTop` and otherwise checks whether the viewport is within two pixels of the bottom. A user scroll away from the bottom turns following off. `scrollToLatest()` enables following again.

`scrollToMatch()` takes the current entry from `matchPositions`, which contains positions in the **filtered** collection. It sets `scrollTop` to `filteredIndex * ROW_HEIGHT` through `setScrollTop()`. The browser clamps the position near the end of the list. `nextMatch()` and `previousMatch()` wrap at the ends.

## Filtering and search

`applyFilters()` rebuilds the index when levels or the search text change. An empty level selection means All. `makeSearchPattern()` escapes punctuation so search terms are treated literally. `highlightMatches()` builds text and `mark` nodes for the visible messages. Incoming records are checked individually by `addLog()`.

## Screenshots

_Placeholder for the live log viewer._

_Placeholder for filtered search results and match navigation._

## Validation

Edge browser tests covered initial count, streaming, pause/resume, scrolling, resizing, CSS zoom, filtering, search, match navigation, and console errors. The maximum observed `.log-row` count was 60. A 10-second sustained stream was also checked. Native browser zoom could not be verified in the test environment. Long-duration memory profiling remains outstanding.