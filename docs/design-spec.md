# Design spec

The numbers this extension takes from [Metrology Start](https://github.com/Madelena/Metrology-Start-Menu), with the C++ function that sets each. Lengths are design pixels, drawn at 1.25 times on the page as Metrology Start's full screen does.

## Grid

`TileGrid`, `GridFromSettings`

| | |
| --- | --- |
| Cell, gap | 48, 4 (one step is 52) |
| Small, Medium, Wide, Large | 48x48, 100x100, 204x100, 204x204 |
| Group | 6 cells (3 Medium tiles) or 8 cells (4 Medium tiles) |
| Between group columns, between groups | 32, 24 |

## Tile styles

| | Metro | Fluent | Source |
| --- | --- | --- | --- |
| Corner radius | 0 | 4 on tiles and controls, 8 on dialogs | `StyleCorners` |
| Tile fill | accent, darkened, 90% | white at 12% dark, 70% light | `MetroFill`, `TileFill` |
| Tile text | always white | follows the theme | `TileFill` |
| Shadow | none | `0 1.5px 4px`, black at 40% dark, 16% light | `AddElevation` |
| Tile stroke | none | 1px, white 9% dark, black 7% light | `ElevationStroke` |
| Reveal border | 2px | 1px | `MakeRevealLights` |

Fluent options, both off by default: **Tile backplate** (`BackplateColor`) puts #1F1F1F or #E6E6E6 at 70% under the fill. **Tile blur** (`AddTileBlur`) blurs the background behind each tile.

## Background

Acrylic (`BackdropEffectFactory`) is blur 30 and saturation 1.25 under a tint: #1F1F1F at 65% dark, #E6E6E6 at 60% light. Flat color is the same tint, opaque.

## Pointer

- **Tilt** (`AddTilt`): at most `clamp(480 / longer side, 2, 10)` degrees, scale .97, perspective 800px, no easing in.
- **Reveal** (`AimReveal`): radius 100. Surface light white 25% to 10%, or black 15% to 6%, at .6 on hover and 1 when pressed. Border light on nearby tiles white 55%, or black 35%, to clear.
- **Lift**: scale 1.04 while dragging.
- **Drop slot** (`PreviewDrop`): a 2px outline in the gap around the tile, white 70% or black 66%. The tile left at home is at 50%.
- **Group names** stay under the title while Horizontal, until their group has scrolled away.
- **Insert bar** (`BuildInsertBar`): 2px, in the middle of the gap. Dropping a tile between groups is not in Metrology Start, and follows Windows 8.

## Type

Segoe UI Variable, then Segoe UI, then the system font. The fonts, sizes, and weights are in `styles/type.css`: tile text and headings from `StyleText`, and the rest from Windows' [tile text styles](https://learn.microsoft.com/en-us/windows/uwp/launch-resume/create-adaptive-tiles), whose largest number is 46.

| | Size and weight |
| --- | --- |
| Title | 32, 300 |
| Tile name, live text | 12, 400, at 70% when secondary |
| Group name | 14, 400 |
| Live heading | 15, 600 |
| Live heading on Large | 18, 400 |
| Time on Medium, date on Small | 24, 300 |
| Temperature, date | 34, 300 |
| Date and time on Wide and Large | 46, 300 |

The name sits in a 24px row, 4px above the bottom edge, with 8px at the sides (`AddBranding`). Icons are 24 on Small, 40 on Medium and Wide, 72 on Large.

Glass icons follow `GlazePixels`: white, with brightness as the opacity. New here: on light tiles they are dark instead, and an icon that would blend into its tile, or vanish as glass, shows as a plain shape. A site's own tile color is also new.

## Weather tile

After the tile of Microsoft's Weather app, as shown in Microsoft's [tile documentation](https://learn.microsoft.com/en-us/windows/uwp/launch-resume/create-adaptive-tiles): white text and yellow suns over a sky that goes with the weather, and the place along the bottom.

| | Faces |
| --- | --- |
| Small | Icon and temperature |
| Medium | Condition, temperature, high over low. Then 3 hours |
| Wide | The same. Then 5 hours, then 5 days |
| Large | The same with 5 days under it. Then with 5 hours |

## Wallpaper

Layers move 1/3, 2/3, and all of the way, which is 35% of how far the tiles scroll, up to 16% of the window.

## Motion

| | |
| --- | --- |
| Page slide (`SlidePages`) | 250ms, `cubic-bezier(.1,.9,.2,1)` |
| Live tile slide (`TurnFaces`) | 700ms, `cubic-bezier(.16,1,.3,1)` |
| Live tile 3D flip (`TurnFaces`) | 700ms, the whole tile, out `cubic-bezier(.32,0,.67,0)`, in `cubic-bezier(.33,1,.68,1)` |
| Next face (`FlipDelay`) | after 6s plus up to 4s at random, first after 2 to 8s |
| Tiles pushed by a drag | 200ms |
| Page opening | 350ms, `cubic-bezier(.1,.9,.2,1)`, from 80px to the right at .9 scale, starting up to 250ms later toward the right |
| Launching a tile | 450ms, `cubic-bezier(.45,0,.15,1)`, turning over; the page is asked for after 300ms |
| The other tiles on a launch | 200ms, to .9 scale and clear |

Both tile styles move the same way. Metrology Start has neither the opening nor the launch; both follow how newMetroTab moved, written from scratch.

With reduced motion, all of these are instant.

## Settings card

`BuildSettingsCard`, `SettingsRow`. Title 20px semibold. Two panes from 840px wide, with a 232px preview, else a 140px preview above the rows. Rows are at least 64px tall and 4px apart, with labels at 14px and descriptions at 12px, 70%. Card fill #2B2B2B dark, #F9F9F9 light, over a 30% black scrim. Options that depend on another sit in an expandable group under it, closed at first, as in Windows 11 Settings.

## Tile shade

`ResolveShade`. Auto darkens a picture 45%. Custom stacks, from the picture up: Blur, Accent color, Darken, Gradient. Their starting strengths are 50, 45, 45, and 50.

## What a browser changes

- **Mica and Desktop wallpaper** are not available to a web page, so Background is Flat color, Picture, or Acrylic, which blurs the picture.
- **Accent color** can't be read from Windows, so it is a setting.
- **Focus ring** is new: 2px in the text color with a 1px gap in the background color.
