# Chrome Web Store privacy answers

Text for the Privacy practices tab of the developer dashboard. Update it, and [the privacy policy](../PRIVACY.md), whenever `manifest.json` gains a permission or the code contacts a new host.

## Single purpose

> Replaces the new tab page with a customizable start screen of tiles that open the user's sites and show live information they choose, such as feeds, calendars, weather and bookmarks.

## Permission justifications

**storage**

> Saves the user's tiles, groups and settings on their own device.

**favicon**

> Shows the icons the browser already has for the user's sites on tiles, bookmarks and search results, without contacting those sites.

**search**

> Sends what the user types in the start page's search box to their browser's default search engine. Selecting a weather tile searches for that place's weather the same way. The extension never changes or replaces the search engine.

**bookmarks** (optional)

> Requested when the user opens All bookmarks or adds a bookmarks group. Shows, searches and opens bookmarks, and renames or deletes one at the user's request. Bookmarks are not sent to anyone.

**topSites** (optional)

> Requested when the user adds a Most visited group. Shows those sites as tiles. The list is not saved or sent to anyone. If the user has also allowed access to one of the sites, its icon is fetched from that site.

**sessions** (optional)

> Requested when the user adds a Recently closed group. Lists recently closed tabs and windows, and reopens the one the user selects.

**tabs** (optional)

> Requested together with sessions, only for the Recently closed group. Without it the browser leaves out the titles and addresses of closed tabs, so there would be nothing to show. The extension does not monitor open tabs.

**Host permissions: https://\*/\* and http://\*/\*** (optional)

> No site access is granted at install. Users add their own RSS feeds, calendars (ICS) and website tiles, which can be on any site, so the sites can't be listed in advance. The extension asks only for the sites involved, at the moment the user adds a tile, imports a backup or turns on a feature that needs them. It uses the access to read feeds, calendar events, and a site's name, icon and color. The optional Bing daily wallpaper asks for Bing alone. It injects no scripts into pages. http is included because some feeds and home network sites have no https.

## Remote code

> No, I am not using remote code.

All scripts are in the package. Feeds, calendars and forecasts are read as data and never run.

## Data usage

The store counts data as handled even if it never leaves the device, so these are ticked although the developer receives nothing.

| Category | Answer | Why |
| --- | --- | --- |
| Personally identifiable information | No | None is asked for |
| Health information | No | |
| Financial and payment information | No | |
| Authentication information | No | No passwords or sign-ins; see the note on calendar links |
| Personal communications | No | No email or chat is read |
| Location | **Yes** | The weather place the user picks is sent to Open-Meteo |
| Web history | **Yes** | Most visited sites and recently closed tabs are shown |
| User activity | No | Clicks, scrolling and typing are not recorded |
| Website content | **Yes** | Feeds, calendars, and sites' names and icons are read |

**Calendar links** can contain a private key. They are stored on the device, sent only to the calendar's own host over HTTPS, and shown only by host name. The policy says so.

Tick all three certifications. Each is true of the current code:

- Data is not sold or transferred to third parties outside the approved uses. Open-Meteo, Bing, the search engine and the user's own sites get only what a feature needs.
- Data is not used or transferred for purposes unrelated to the single purpose.
- Data is not used or transferred to determine creditworthiness or for lending.

## Privacy policy URL

The public address of `PRIVACY.md`. It must open without signing in.

## Before submitting

- Publish `PRIVACY.md`, with a new date if it has changed.
- Compare the category names and certifications with the dashboard: its documentation shows them only as pictures, so those here are from memory.
