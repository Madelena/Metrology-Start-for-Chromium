# Architecture

## Layers

Each layer only imports from those above it.

| Folder | Holds | Touches |
| --- | --- | --- |
| `src/model` | The layout, tile placement, edits, colors, backups | Nothing, except `store.js`, which saves |
| `src/live` | Reading feeds, calendars, weather and the browser's lists | Network and `chrome.*` |
| `src/state.js` | The layout on screen | `store.js` |
| `src/view` | Everything drawn, and all input | The page |
| `src/start.js` | Joins them | |

`src/boot.js` is the one script that is not a module. It sets the theme before the first paint, from a copy in `localStorage`.

## How a change travels

1. Something in `src/view` calls `edit()` in `src/state.js` with a function from `src/model/edit.js`.
2. `edit()` changes a copy of the layout, settles it, saves it and calls the listeners in `src/start.js`.
3. They draw the look and the tiles, and tell the scheduler which live keys are in use.
4. Other tabs hear of it from `chrome.storage.onChanged` and do the same.

An open dialog edits with `save: false`, so the page shows the change but nothing is kept until OK. While a dialog or drag is open, `holdOtherTabs()` keeps other tabs' changes waiting.

## Tiles

A tile's `id` says what it is: a kind, a colon and a target, such as `rss:https://example.com/feed` or `weather:51.51,-0.13`. The other fields say how it looks.

`TileView` keeps one element for each tile while it exists, and only rebuilds its faces when something other than its place has changed. `Flipper` turns the faces. A tile's button or link sits over its faces, apart from the items of a list, which sit over the button.

## Placement

Both rules are in `src/model/arrange.js`, as pure functions.

- **Vertical:** every tile keeps its own cell. `arrangeTiles` is a port of Metrology Start's.
- **Horizontal:** `packColumns` fills columns from the order of the tiles and the height of the window, and saves nothing. Saved cells are only cleared in a group that is rearranged, so switching back restores the rest.

## Live data

`src/live/scheduler.js` works with live keys, such as `rss:URL`, `ics:URL` or `weather:LAT,LON`. What was last read is shown at once from IndexedDB, then refreshed if it is old. A Web Lock lets one tab fetch while the others wait for a `BroadcastChannel` message. The browser's own lists are never stored.

There is no background worker, so nothing runs while no Start page is open.

## Storage

| Where | What |
| --- | --- |
| `chrome.storage.local`, `layout` | The layout, in the same shape as Metrology Start's `layout.json` |
| IndexedDB `metrology-start` | `images`: icons and backgrounds. `live`: what was last read |
| `localStorage` | `look` for `src/boot.js`, and which bookmarks view was last used |

Pictures are named in the layout as `image:` and a key, which keeps the layout small enough to sync one day.
