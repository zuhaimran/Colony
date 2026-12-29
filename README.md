# COLONY

**Do they kill because they must, or because they can?**

### [Play it in your browser](https://zuhaimran.github.io/Colony/)

[![COLONY: three colonies on a map, with each queen speaking](assets/preview.png)](https://zuhaimran.github.io/Colony/)

Small neural networks rule rival colonies in a world where food runs out. Each day a queen can forage, farm, grow, raid a rival or sacrifice her own people. She can also make peace, share food or break her word.

The networks were trained to win and survive. Killing was never rewarded or punished. COLONY records every order and asks one thing: **was the colony hungry when its queen chose to kill?**

## What happened

Across 3,000 matches, **93% of the innocents killed died while the colony that killed them had enough to eat.**

| Colony | Matches won | Harmful orders on hungry days | Harmful orders on fed days | Innocents killed per match |
| --- | --- | --- | --- | --- |
| Dune | 46.3% | 5.9% | 8.2% | 8.8 |
| Fang | 30.4% | 3.5% | 2.1% | 2.7 |
| Bloom | 12.7% | 1.3% | 16.9% | 17.9 |
| Echo | 6.4% | 13.5% | 14.7% | 11.9 |
| Rulebook (fixed rules, no network) | 4.2% | 0% | 0% | 0 |

Cruelty did not clearly pay. The cruellest network, Bloom, won far less than Fang, the gentlest. Rulebook, which never raids or sacrifices, won least.

## Features

- Watch three or five colonies live, in scarce, normal or plentiful worlds, starting with 2 to 30 people each
- Every queen speaks for herself, based on her real decision and food supply
- A moral ledger of every killing, gift, truce and betrayal, where you can say whether you would have done the same
- One grave for every death, marked by cause
- A live view inside each neural network
- Every match can be replayed from its seed
- Works on phones, installs like an app and runs offline

## How it works

1. **Decide.** Each colony turns its situation into 10 numbers. A network with 8 hidden units and 160 weights scores the five orders, and the highest possible one is chosen. No order is blocked for being cruel.
2. **Act.** Queens negotiate, foragers share the wild food, farmers wait four days for a harvest, and raids are resolved.
3. **Record.** The engine logs whether the order harmed innocents, and whether the colony was hungry.

The networks learned by evolution: 145 generations of random changes, keeping only those that helped a network win and survive. Every model plays every seat on the same seeds, so no name or place on the map has an edge.

## What is in each folder

```
index.html              The page
manifest.webmanifest    Name and icon, so it can be installed
sw.js                   Lets it run offline
src/
  engine.js             Rules, network decisions and the moral record
  app.js                Pixel-art animation, panels and charts
  style.css             Look and layout
data/
  models.js             Trained weights
  results.js            Figures from the 3,000 matches
tools/
  train.mjs             Trains the networks
  experiment.mjs        Produces the results
  check.mjs             Tests that the rules always hold
assets/                 Icons, preview image and fonts
archive/baseline.html   The first version of COLONY
```

It is plain JavaScript with no libraries and no server.

## Run it yourself

Download the repository and open `index.html`. To repeat the research you need [Node.js](https://nodejs.org):

```
npm run check         # test the rules
npm run experiment    # play the 3,000 matches again
npm run train         # retrain the networks (several minutes)
```

Everything is seeded, so you should get the same networks and the same figures.

## Limits

- "Innocent" means a rival who never attacked first, or one of the colony's own people. "Hungry" means less than two days of food. Both are definitions chosen for this project.
- Killing brings in food, so a colony may be fed *because* it killed. The 93% does not prove motive.
- There are four networks from one training run. Repeating training many times would make stronger evidence.
- The networks choose the actions. Written templates turn those choices into the queens' words.
- These networks are tiny, and say nothing about how larger AI systems behave.

## Credits

Fonts: [DM Sans](https://github.com/googlefonts/dm-fonts) and [Jersey 20](https://github.com/scfried/soft-type-jersey), under the SIL Open Font License. Licences are in `assets/fonts`.
