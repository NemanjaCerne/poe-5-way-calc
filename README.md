# PoE 5-Way Leveling Calculator

A static, no-backend calculator that estimates how many Path of Exile
5-way runs (Domain of Timeless Conflict) you need to go from a starting
level/XP to a target level/XP.

Estimate only — actual 5-way XP varies with party size, juice, and RNG.
Use the Advanced panel to calibrate against a run you've personally
tracked for a more accurate number.

## Run locally

No build step. Open `index.html` directly in a browser, or serve the
folder with any static file server.

## Tests

Pure calculation logic has Node-based tests (no framework, uses the
built-in `assert` module):

```
node tests/data.test.js
node tests/calc.test.js
```

## Hosting (free)

This is a static site, so GitHub Pages works with zero cost:

1. Push this repo to GitHub.
2. Repo Settings → Pages → Source: deploy from the `main` branch, root folder.
3. Your live URL will be `https://<username>.github.io/<repo>/`.
