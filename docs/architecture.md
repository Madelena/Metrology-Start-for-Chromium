# Architecture

## Layers

Each layer only imports from those above it.

| Folder | Holds | Touches |
| --- | --- | --- |
| `src/model` | The layout, tile placement, edits, colors, backups | Nothing, except `store.js`, which saves |
| `src/live` | Reading feeds, calendars, weather, and the browser's lists | Network and `chrome.*` |
| `src/state.js` | The layout on screen, with its automatic groups filled | `store.js` |
| `src/view` | Everything drawn, and all input | The page |
| `src/start.js` | Joins them | |

`src/boot.js` is the one script that is not a module. It sets the theme before the first paint, from a copy in `localStorage`.

## How a change travels

1. Something in `src/view` calls `edit()` in `src/state.js` with a function from `src/model/edit.js`.
2. `edit()` changes a copy of the layout, settles it, saves it, and calls the listeners in `src/start.js`.
3. They draw the look and the tiles, and tell the scheduler which live keys are in use.
4. Other tabs hear of it from `chrome.storage.onChanged` and do the same.

An open dialog edits with `save: false`, so the page shows the change but nothing is kept until OK. While a dialog or drag is open, `holdOtherTabs()` keeps other tabs' changes waiting.

## Tiles

A tile's `id` says what it is: a kind, a colon, and a target, such as `rss:https://example.com/feed` or `weather:51.51,-0.13`. The other fields say how it looks.

`TileView` keeps one element for each tile while it exists, and only rebuilds its faces when something other than its place has changed. `Flipper` turns the faces. A tile's button or link sits over its faces.

## Automatic groups

A group whose `source` is a live key, such as `topsites:` or `bookmarks:12`, fills itself. Every time the layout is set, `complete()` in `src/state.js` calls `fillGroup()` in `src/model/edit.js`, which adds ordinary website tiles marked `auto` after the pinned ones.

- **Saved:** the source, `count`, `size`, and `hidden` (the sites removed from it). Tiles marked `auto` never are.
- **Pinning:** moving, resizing, or customizing an automatic tile clears `auto`, so it is saved from then on.
- **Nothing to show:** a `notice:` tile says why, such as a missing permission. It is never saved, moved, or found by search.
- **Older layouts:** `readLayout` turns the `bookmarks:`, `topsites:` and `recent:` tiles of version 0.1 into groups.

## Wallpapers

`src/view/drawings.js` works out the shapes of each one, the same every time, and `src/view/wallpapers.js` draws them as three SVG layers in five tones of the accent color, with grain and worn ink as masks. There are no picture files. `styles/pages.css` moves the layers with a scroll timeline, which needs no script. In the layout, `backgroundPicture` is `wallpaper:NAME`, `bing:`, or a picture's address.

## Placement

Both rules are in `src/model/arrange.js`, as pure functions.

- **Vertical:** every tile keeps its own cell. `arrangeTiles` is a port of Metrology Start's. The group columns in use are centered, and `styles/pages.css` lines the title, the buttons, and All bookmarks up with their outer edges.
- **Horizontal:** `packColumns` fills columns from the order of the tiles and the height of the window, and saves nothing. Saved cells are only cleared in a group that is rearranged, so switching back restores the rest.

## Live data

`src/live/scheduler.js` works with live keys, such as `rss:URL`, `ics:URL` or `weather:LAT,LON`. What was last read is shown at once from IndexedDB, then refreshed if it is old. A Web Lock lets one tab fetch while the others wait for a `BroadcastChannel` message. The browser's own lists are never stored.

`icon:SITE` is the icon of a website tile that keeps none of its own, as in a group that fills itself. Without permission to read the site, the tile shows the browser's icon, which is at most 32 pixels and is enlarged to match the others. Icons are kept as they came: `src/view/tile-icon.js` leaves out their empty margins as it draws them.

There is no background worker, so nothing runs while no Start page is open.

## Storage

| Where | What |
| --- | --- |
| `chrome.storage.local`, `layout` | The layout, in the same shape as Metrology Start's `layout.json` |
| IndexedDB `metrology-start` | `images`: icons and backgrounds. `live`: what was last read |
| `localStorage` | `look` for `src/boot.js`, which bookmarks view was last used, and `hiddenFolders`, as a folder's id means nothing in another browser |

Pictures are named in the layout as `image:` and a key, which keeps the layout small enough to sync one day.
