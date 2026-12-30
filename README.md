# Jed's games

Each game lives in its own folder with its own `index.html`. `arcade.json` lists them all.

| Game | Play it |
|---|---|
| Crashers | https://williams-kids-games.github.io/jed-game/crashers/ |
| Sneaky Babies | https://williams-kids-games.github.io/jed-game/sneaky-babies/ |

## Adding a game
1. Make a new folder with a short lowercase name, like `dragon-run`.
2. Put `index.html`, `cover.png` (800x450) and all the game's files in it. Use relative paths only.
3. Add the game to `arcade.json`.
4. Optional: add a short silent clip as `preview.mp4` and list it as `preview` in `arcade.json`. It plays when you hover over the game.
5. On Escape at the title screen, run `window.parent.postMessage({ type: 'williams-arcade:exit' }, '*');`

Crashers uses Three.js (MIT license, see `crashers/vendor/THREE-LICENSE.txt`).
