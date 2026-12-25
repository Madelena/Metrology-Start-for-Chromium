# Test checklist

What the automated tests can't do. Go through it before a release, in Chrome and in Edge.

## Permission prompts

The tests run with permissions already given, as they can't press the browser's own prompts.

- [ ] Add a website tile. The browser asks to read that site, and Deny still adds the tile
- [ ] Add an RSS feed tile. Deny shows "Select to allow access", and selecting it asks again
- [ ] Select the notice in each of Most visited, Bookmarks, and Recently closed. Each asks once and then fills
- [ ] Choose Bing daily wallpaper. The browser asks for bing.com, and Deny keeps an Allow access button in the dialog
- [ ] In Customize group, for Most visited and for a group of pinned websites, select Allow access beside Sharper icons. The icons turn sharp
- [ ] Open All bookmarks before allowing it, and allow it from there
- [ ] Select Update next to Update website colors. There is one prompt for all the sites, and Deny keeps the colors there are
- [ ] Import a backup with feeds. There is one prompt for all of them

## Pointer

- [ ] Mouse wheel: the tiles pan smoothly, and one fast scroll never reaches All bookmarks by itself
- [ ] Precision touchpad: the same, and sideways swipes don't go back in history
- [ ] Touch: scrolling, holding a tile for its menu, dragging, and swiping up
- [ ] Tilt and reveal look like Metrology Start's, side by side

## Look

- [ ] Metro and Fluent, light and dark, against Metrology Start
- [ ] 100%, 150%, and 200% scaling, and a window 500px wide
- [ ] A photo as the background, with Acrylic, Tile blur, and Tile backplate
- [ ] Each wallpaper in light and dark, scrolling both ways: the layers glide and never show an edge
- [ ] The Weather tile in each size, against Microsoft's
- [ ] No flash of the wrong theme when a tab opens
- [ ] Tiles come in smoothly in a new tab, and a launched tile fills the page before its site shows

## Real sources

- [ ] A calendar from Google and one from Outlook, with repeating events
- [ ] Weather for a place in another time zone
- [ ] Bing's daily picture changes the next day
- [ ] A few busy news feeds, left open for an hour

## Assistive technology

- [ ] Narrator reads tiles with their content, groups, menus, and dialog rows
- [ ] High contrast (Contrast themes) keeps tiles and focus visible
- [ ] With Animation effects off, nothing slides or flips, and wallpapers stay still
