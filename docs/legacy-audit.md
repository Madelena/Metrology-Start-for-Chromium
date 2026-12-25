# What the original extension did

An audit of [newMetroTab-Revival](https://github.com/patrickHD/newMetroTab-Revival) made on 2026-12-24, before this rebuild. It records why no code was reused, and which ideas were. File paths are inside the original's `1.1.0_0/` folder.

## Ads and tracking

Everything below ran over plain HTTP against `newtabplus.com`, `newmetrotab.com` or, for Chinese users, `weidunewtab.com`. The first is now a parked domain and the second no longer resolves.

| Where | Sent | Received |
| --- | --- | --- |
| `js/inicio.js:508` `click.php` | every clicked tile's URL, a permanent install ID, the locale | ignored |
| `js/inicio.js:139` `ip.json.php` | locale, install ID, version | rewrites of any tile's link, icon, label, and HTML |
| `js/inicio.js:382` `recommed.php` | language, last visit | promoted tiles and a pop-up to add them |
| `js/inicio.js:99` `getAddress.php` | the IP address | a city for the weather tile |
| `js/llamadas.js:5` `getRemind.php` | last reminder | a red dot on the tile store |
| `js/lateral.js:493` tile store | category | tiles to add, as HTML |
| `appgoogle/searchSuggest.js:3` | every keystroke in the search app, the install ID | suggestions, as HTML |

It also carried an AdSense search ID (`appgoogle/index.html:213`), two referral links, and a banner in Options.

## Security

- Text and HTML from remote servers, and page titles, went into `innerHTML` in at least five places.
- The RSS options asked for a reader account's email and password, and kept the token in plain text.
- Import wrote any key it found in the file into `localStorage`.
- `management` and `<all_urls>` were required at install.

## Dead services

Wunderground, Google Feed API, Google Calendar's old feed, Google+, Digg Reader, AOL Reader, DeviantArt DiFi, 500px, Yahoo Mail, and Grooveshark no longer answer, so most live tiles showed nothing.

## Licensing

Neither the original nor the revival has a licence, and its first author says it was sold in 2013. It also bundled Microsoft's Segoe UI font files, uncredited backgrounds, and traced brand logos. None of these are in this repository.

## Ideas kept, written from scratch

- Tiles filling groups to the window's height, then wrapping into the next column.
- Finding a site's name, icon, color, and feed from its page.
- Tiles flying in as the page opens, and turning into the page they launch.
- The world clock, bookmarks, and recently closed tabs.

## Left out

The camera, character map, TED, and Flickr mini-apps, the tile store, sharing buttons, custom CSS, and the avatar menu.
