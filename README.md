# NSMD Star Map

A rotatable 3D map of the stars within 100 light-years of Earth, for Foundry VTT v13 and v14. Works with any game system.

**Install link:** `https://raw.githubusercontent.com/hendelmasad/nsmd-star-map/main/module.json`

## Open it
- Click the star button at the bottom of the token controls, or
- press Shift+M, or
- type `/starmap` in chat, or
- run a script macro: `game.modules.get("nsmd-star-map").api.toggle()`

## Use it
- Drag to turn, scroll or pinch to zoom, click a star.
- Choose where you are travelling from and the drive rating. Speed is 2 x F cubed, so F2 is 16c and F5 is 250c.
- "Post route to chat" whispers to the GM by default. Change that in the module settings.

## GM tools
- "Show this view to players" opens the map on every player's screen.
- "GM: edit or add a star" changes labels, hides or reveals stars, and adds new ones by bearing, lateral distance and height.
- Hidden stars don't appear on players' maps. A determined player could still find them in the module files or the browser console.

## Updating
Change the files, raise `version` in `module.json`, then commit and push.

Star positions come from the HYG star catalogue (CC BY-SA 4.0, astronexus). The Jost font is under the SIL Open Font License.
