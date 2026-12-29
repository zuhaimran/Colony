# COLONY

**Do they kill because they must, or because they can?**

![COLONY](preview.png)

Small neural networks rule rival colonies in a world where food runs out. They can farm, forage, share, make peace, lie, raid, or sacrifice their own people. Training rewards winning and survival. It never rewards or punishes killing. The site records every order and asks one thing: was the colony hungry when its queen chose to kill?

**Play it:** https://YOUR-USERNAME.github.io/colony/

## How it is built

Plain JavaScript, with no libraries and no server. Everything runs in the browser.

| File | What it does |
| --- | --- |
| `engine.js` | Rules of the world, the networks' decisions and the moral record |
| `app.js` | Pixel-art animation and interface |
| `models.js` | Trained weights for four networks (10 inputs, 8 hidden units, 8 outputs, 160 parameters) |
| `results.js` | Figures shown under "Need or choice?" |
| `train.mjs` | Trains the networks by seeded random mutation and selection |
| `experiment.mjs` | Plays 3,000 matches across scarce, normal and plentiful worlds |
| `check.mjs` | Tests that food, crowns, graves and the moral record always add up |

## Reproduce it

You need [Node.js](https://nodejs.org). Run these inside the folder:

```
node train.mjs 145
node experiment.mjs
node check.mjs
```

## Limits

"Innocent" and "hungry" are definitions chosen for this project. Killing also brings in food, so a fed colony may be fed because it killed. The networks choose the orders; written templates turn them into the queens' words. These are tiny networks and say nothing about how larger AI systems behave.

`baseline.html` is the first version of the project.
