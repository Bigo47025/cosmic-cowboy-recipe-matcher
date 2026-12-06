<div align="center">

<img src="assets/logo.png" alt="Cosmic Cowboy logo: a cowboy on a cow under a UFO" width="120">

# Cosmic Cowboy Recipe Matcher

**Paste a recipe or snap a photo of one, and see which Cosmic Cowboy dry-mix jars fit it.**

[**Open the live app**](https://bigo47025.github.io/cosmic-cowboy-recipe-matcher/)

<img src="screenshots/phone-results.png" alt="Phone screenshot of the matcher showing a Cream of Everything match for a green bean casserole" width="260"> &nbsp; <img src="screenshots/result-card.png" alt="Shareable result card with three jar matches" width="260">

</div>

## What it does

- **Bring a recipe three ways:** paste the text, upload a `.txt` or `.md` file, or upload or snap a photo of a recipe card. Photos are read with OCR, then you can fix any mistakes before matching.
- **Reads the recipe:** finds the title, ingredient lines (with quantities like `2 1/2 lb` or `½ cup`), the dish type, and the flavors it leans on.
- **Scores every jar in the open:** each jar gets a score out of 100 from clear rules, and the app shows you the points behind each one under "Why it fits".
- **Tells you what to do with it:** how much to use, how and when to add it, and which ingredients in your recipe it can replace (canned cream soup, broth, the dry base of a from-scratch biscuit, and so on).
- **Gives amounts that fit your recipe** when the jar label has a ratio, for example "your recipe uses 3 cans of soup, so whisk 1 cup of mix into 3 cups cold water."
- **Shareable result card:** share or download a PNG, or copy the result as text.
- **Sample recipes** to try right away.

## Your recipe never leaves your device

Everything runs in the browser. There is no server, no account, no analytics and no upload. The OCR engine ([Tesseract.js](https://github.com/naptha/tesseract.js), Apache-2.0) and its English language data are **bundled in this repo** under `vendor/`, so even the photo reader loads from the same site and makes no outside requests. The browser tests check this: every request stays on the site and none send data out.

## How the matcher scores a jar

| Rule | Points | What it looks for |
| --- | --- | --- |
| Dish type | +30 | The recipe looks like a dish the jar is made for (biscuits, gravy, casserole, pancakes...) |
| Ingredient swap | up to +55 | The recipe lists something the jar replaces, such as canned cream soup, broth, or the flour and leavening of a from-scratch mix |
| Spice overlap | +3 each, up to +12 | Spices in your recipe that the jar already holds, from the label ingredients |
| Keywords | +3 each, up to +9 | Words tied to the jar, like "gravy" or "pot roast" |
| Flavor tags | +3 each, up to +9 | Garlic, creamy, smoky, tangy and so on, matched to each jar's tags |
| Bonus cues | up to +14 | A few classic pairings, like beef roast with Beef Bouillon |

60 and up is a great fit, 40 to 59 a good fit, 20 to 39 could work. Below 20 no jar is shown. All weights live in `data/products.json`, so you can read or change them.

## The product data

[`data/products.json`](data/products.json) holds the 11 dry-mix jars: name, label ingredients, allergens, sizes, label directions, flavor tags, best-for dishes, matching keywords and swap rules. Amounts marked **from the label** come from the jar label. Anything else is clearly worded as a general tip ("start with about 1 tbsp per lb, taste and adjust"). The label on the jar is always the final word, and allergens are worth asking about before you serve or gift anything. No prices are included.

## Run it locally

```bash
npm run serve          # then open http://localhost:8080
npm test               # unit tests for the parser and matcher (Node 18+)
npm run test:browser   # headless Chromium checks (needs puppeteer-core and Chrome)
```

## Project layout

```
index.html          the app
js/matcher.js       parser + scorer (pure functions, unit tested)
js/ocr.js           photo -> text with the bundled Tesseract.js
js/app.js           UI, result card
data/products.json  jars, scoring rules, dish and flavor lists
data/samples.json   sample recipes
vendor/tesseract/   OCR engine and English data (offline)
tests/              unit and browser tests
```

Cosmic Cowboy is a small homestead-goods brand from Greater Cincinnati. Pickup is in Greendale, Indiana. See the [Cosmic Cowboy page](https://bigo47025.github.io/cosmic-cowboy/).

## License

MIT for the code. Tesseract.js and its core are Apache-2.0 (see `vendor/tesseract/`). Brand marks belong to Cosmic Cowboy.
