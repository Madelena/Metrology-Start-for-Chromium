# Metrology Start for Chromium

Live tiles for the new tab page, in Metro or Fluent, with no ads and no tracking. The browser sibling of [Metrology Start](https://github.com/Madelena/Metrology-Start-Menu) for Windows.

## Features

- **Two tile styles:** Metro or Fluent, in light or dark, with an accent color, a flat, picture, or acrylic background, and your own title in place of Start.
- **Website colors:** tiles take the color of the site they open, or the accent color.
- **Two icon styles:** Color, or Glass for white see-through icons.
- **Two layouts:** sideways, as in Windows 8, or downward in group columns, as in Metrology Start.
- **Live tiles:** websites with their own feeds, RSS and Atom, calendars from ICS links, weather, and world clocks.
- **Automatic groups:** fill themselves with your most visited sites, a bookmark folder, or recently closed tabs. Pin tiles to them, or remove the ones you don't want.
- **Wallpapers:** nine that take the accent color and move as you scroll, as in Windows 8, or Bing's daily wallpaper, or your own picture.
- **All bookmarks:** scroll on past the end of the tiles, or select **All bookmarks** at the bottom left, which shows at the end of the tiles when they scroll down. Type there to filter them, or right-click a folder's name to hide it.
- **Search box:** finds tiles and bookmarks, or searches the web with the browser's own search engine. Enter opens the first result. It can sit on the left, center, or right.
- **Backup:** export and import everything as one file, including layouts from Metrology Start for Windows.
- **Keyboard:** everything works without a mouse.

## Install

Needs Chrome, Edge, or another Chromium browser, version 126 or later.

1. Download or clone this folder.
2. Open `chrome://extensions` (or `edge://extensions`) and turn on **Developer mode**.
3. Select **Load unpacked** and choose the folder.

There is nothing to build.

## Fonts, sizes, and spacing

- **Text:** the fonts, sizes, and weights are in [styles/type.css](styles/type.css). `--text-scale` changes every size at once.
- **Dimensions:** the sizes of tiles, icons, and controls, the corners, and the paddings, margins, and gaps are in [styles/dimensions.css](styles/dimensions.css). `--tile-scale` changes every tile at once, and `--space-scale` all the spacing.

Most are in design pixels: 1.25 CSS pixels, or 1 in a window up to 760px wide or 640px tall. Reload the new tab page to see a change.

## Keyboard

| Key | Does |
| --- | --- |
| Tab | Moves between the search box, the tiles, and the bookmarks button |
| Arrow keys, Home, End | Move between tiles and group names |
| Enter, Ctrl+Enter | Opens a tile, here or in a new tab |
| Shift+F10 or Menu | Opens the tile's menu |
| Ctrl+Shift+arrow | Moves the tile, or the group when its name is focused |
| F2 | Renames the group |
| Any letter | Starts a search, or filters All bookmarks |

A new tab puts the keyboard in the address bar, and an extension can't change that. Press Tab or click the page first.

## Privacy

Nothing is collected, and a new install makes no network requests. After that it only contacts:

- **Sites you add,** for their name, icon, feeds, and calendars. The browser asks you first. Requests carry no cookies.
- **Sites in a group,** for sharper icons, if you select **Allow access** in Customize group.
- **Wherever a feed keeps its pictures,** while a tile shows them.
- **[Open-Meteo](https://open-meteo.com/),** if you choose a place for a weather tile. The position sent is rounded to about 1 km.
- **[Bing](https://www.bing.com/),** if you choose Bing daily wallpaper. The browser asks you first. The request carries your browser's language, and no cookies.

Bookmarks, most visited sites, and recently closed tabs each ask for permission when first used, and stay on your computer. Only the host of a calendar link is ever shown, and backups leave those links out unless you include them.

## Credits

- [New metroTab](https://github.com/patrickHD/newMetroTab-Revival), the abandoned extension this one was inspired by. None of its code is used here, and [the audit](docs/legacy-audit.md) says why.
- Weather data by [Open-Meteo.com](https://open-meteo.com/), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Bing daily wallpaper pictures belong to the people named at the bottom of the page, and Bing allows them as wallpaper only. The nine wallpapers that come with the extension are its own drawings; Willow takes after a Zune Originals wallpaper by Chisato Shynja.

Licensed under the [MIT license](LICENSE).
