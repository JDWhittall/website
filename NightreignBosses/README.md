# Nightreign expedition tracker

Open `index.html` to preview the tracker. For GitHub Pages, publish this folder alongside the existing site and open `/NightreignBosses/`. A VPS can serve the same files over HTTPS. No build or server code is needed. The page loads its font and artwork locally.

The site needs `index.html`, `style.css`, `expeditions.css`, `tracker.js`, `expeditions.js`, `sharing.js`, `app.js`, `journal.js` and `assets/`. Keep the workbook off the web server.

## Shared progress

Open [the tracker](https://jdwhittall.com/NightreignBosses/) to join the same Firebase tracker on every device. Older party links still work. **Share tracker** copies the ordinary page URL. No setup, invite or sign-in is required.

**Anyone who visits can edit all six players’ scores and roll for the whole group.** The Firebase record address in `sharing.js` is public by design. Leave access to the rest of the database locked. Keep an occasional backup of the record in case someone changes or corrupts the tracker. To end public access, revoke that path in the Firebase rules. Removing the address from the page alone won’t revoke access.

- Wait for **Live sync** before editing. If the connection drops, edits pause until Firebase reconnects. The tracker ignores old local saves and never uploads them.
- Tick players under **Playing** and click **Roll Nightfarers**. Locks keep a pick across rolls. **Force unique** prevents repeats and clears conflicting unlocked picks when switched on.
- **Spoilers off** hides the extra boss from the page and totals. Revealing the boss only affects the current page until reload.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves the static files. [Firebase Realtime Database](https://firebase.google.com/docs/database/rest/retrieve-data#streaming-from-the-rest-api) stores progress and streams changes to open browsers. The existing database rules require each save to increment the revision, so the browser can retry edits made at the same time.

## Tracking an expedition

1. Choose **Normal**, **Everdark** or **Deep of Night**. The Nightfarer shuffle is shared across all three views.
2. After a run, one person clicks **Log expedition**. Check the prefilled players and Nightfarers, choose the boss and result, and save once for the group. For Deep of Night, select the actual expedition depth. Enter each player’s new in-game rating if available. Leaving it blank keeps the previous rating. For a defeat with a concealed boss, choose **Unknown boss**.
3. In **History**, filter by player or mode. The pencil edits a saved entry. The cross asks for confirmation before removing it for everyone. Edits recalculate later progress in the original order.
4. Open **Stats** to compare win rates, streaks, Nightfarer usage, exact duos and trios, and the toughest bosses by win rate. A run counts once for the team and once for each participating Nightfarer pick. The rating chart shows entries in save order. Drag the slider to inspect any recorded value.

**Normal** keeps the existing shared clears. All three grids allow manual changes. A manual change affects only that cell, leaves the run history intact and never counts as an expedition.

**Everdark** tracks [the eight Sovereigns](https://eldenring.wiki.gg/wiki/Nightreign%3AEverdark_Sovereign). Red edges highlight undefeated bosses. Use **Set rotation** to mark up to three available in the game. These shared diamonds expire on Thursday at 01:00 UTC. The tracker has no automatic weekly feed.

**Deep of Night** shows personal depth, progress to the next depth, best recorded depth and logged wins. Choose a player card to switch the matrix and use **Update rating** to enter a starting rating. The [rating thresholds](https://eldenring.wiki.gg/wiki/Nightreign%3ADeep_of_Night) for depths I–V are 0, 1,000, 2,000, 4,000 and 6,000. A gold tick shows a clear. A purple tick shows an Everdark victory, available for eligible bosses from depth II. Tap repeatedly to cycle through the available states.

Logging an Everdark win in Deep of Night credits both grids and counts as one Deep of Night run. A later standard victory keeps the purple tick. The spoiler setting hides the extra boss and its expeditions from lists and win statistics. Personal ratings still reflect the scores you entered.

## Storage and testing

The original Firebase record remains the starting point. Its `clears` field stores the original Normal grid. Optional `events` store run results, rating updates and manual ticks. An optional `rotation` stores this week's picks. Refresh old browser tabs after deploying the new files. Keep the existing Firebase rule for revisions and set the tracker length limit to 262144. The app stops adding entries near the limit and never silently prunes history. Back up the whole record before removing history.

Run `node --test _tests/expeditions.test.cjs` with Node 22 or later. These tests operate in memory. Opening the real tracker even from a local file connects to the shared database.

<details>
<summary>Hidden row reference (spoilers)</summary>

The extra row’s weakness column lists two elemental options from the [boss guide](https://www.shacknews.com/article/147834/what-is-dreglord-straghess-weakness-in-elden-ring-nightreign).
</details>

## Artwork

Cinzel is bundled under the [SIL Open Font License](assets/OFL.txt). The illustrations are original interpretations made with the built-in image generator. The source images were compressed to WebP for the page.

<details>
<summary>Image generation prompts</summary>

**assets/everdark.webp**

Wide 2:1 contact sheet of EIGHT separate square dark fantasy Everdark Sovereign boss portraits, exact 4-column 2-row equal grid without gaps or borders. A sprite atlas for an Elden Ring Nightreign tracking website. No text, no labels, no letters, no interface. Intense, polished, atmospheric fantasy oil paintings, tightly cropped and centered faces for readability at 40px, very dark inky black backgrounds with violent violet and crimson storm energy, luminous rim lighting. TOP ROW from left to right (1) furious snarling black dire wolf with purple flame mane and red eyes, (2) monstrous jagged-toothed crocodilian beast with huge jaw crackling with blood red lightning, (3) dark spectral moth scorpion hybrid insect with luminous white wings in violet miasma, (4) transcendent enormous purple incandescent celestial jellyfish with flowing tendrils. BOTTOM ROW from left to right (5) ivory ram-skull masked demon with spiraling horns, glowing eyes and orange madness fire on deep crimson, (6) black horned armored centaur knight helmet with a white mane and purple lightning, (7) a feral spiny ivory ice dragon head roaring on icy mauve sky, (8) a red-winged angelic valkyrie with silver full-face winged helmet on crimson mist. Precise squares at quarters horizontally and halves vertically.

**assets/limveld.webp**

Ultra wide 3:1 panoramic landscape painting for a narrow website banner in an Elden Ring Nightreign progress tracker. Full bleed original dark fantasy key art, no words, no letters or UI. The entire LEFT 42% of the canvas is ink-black navy negative space of misty dark crags, sky and a few tiny gold motes. On the RIGHT at 72% across, a lone small gothic knight seen from behind, tattered midnight cape streaming to right in the gale, standing on a rocky promontory looking into a huge moonlit landscape. His helmet at 40% height, his feet at 70% height. Behind him a luminous spectral turbulent cerulean blue tempest with delicate curling ribbons of pale electric blue and cyan magic streaking across swirling night clouds, tiny gold fireflies in wind. Distant gothic spires of a vast ruined castle up on crags at 58% across. Another ruined tower and rugged crags on far right. Strong silhouette and painterly detail. Use dramatic chiaroscuro, dark inky edges, ultramarine, icy blue and slate, a few warm gold particles. Heroic, haunting, fine atmospheric texture and depth, expressive brushwork like a sublime romantic oil painting. All main elements within middle horizontal third to allow cropping top and bottom. No text, no border, no logo.

**assets/bosses.webp**

Square contact sheet, strictly a 3 by 3 grid of exactly nine different equal sized SQUARE boss head portraits for the Elden Ring Nightreign boss tracker, seamless tiles aligned on thirds, no gutters, no lines, NO WORDS, NO LETTERS or UI. High quality detailed dark fantasy concept paintings, dynamic expressive tight close-ups of each creature's face filling its own tile, strong silhouette, glowing rim light, with different rich colored mist backgrounds. Highly legible at small size. Row one from left: (1) snarling black and grey wolf with blazing fiery ember mane and red eyes, (2) massive monstrous crocodile-like beast with a huge jaw full of uneven fangs and gold lightning on bronze sky, (3) a luminous turquoise and dark green winged moth scorpion insect monster with huge bulbous eyes. Row two from left: (4) ethereal translucent blue cosmic jellyfish floating with flowing tendrils on electric blue sky, (5) eerie pale bony skeletal horned ram humanoid with yellow eyes on deep golden orange sky, (6) a black armored centaur knight with horned iron helmet and long flowing wild grey hair on purple sky. Row three from left: (7) pale icy spike-covered frost dragon with open maw on icy sky, (8) silver winged valkyrie helmet angel warrior with white wings and red light on crimson sky, (9) enigmatic black helmeted night knight crowned in blue ghostly flame in an indigo storm. Maintain a uniform painterly style across portraits. No frames, no padding, precisely 3 columns 3 rows.

**assets/nightfarers.webp**

Wide landscape 5:2 ratio contact sheet of ten equal square close up portrait icons of the Elden Ring Nightreign Nightfarers in dark fantasy oil painting style. Precisely FIVE columns and TWO rows. NO BORDERS, NO GAPS, NO TEXT, no captions, no letters, no UI. Each portrait is centered, face large to fit in a small circle crop. Moody dramatic rim light, atmospheric backgrounds. Finely detailed with strong silhouettes. Top row from left to right: (1) Wylder a rugged warrior with closed steel helm and long tousled dark hair and a red scarf, (2) Guardian an eagle headed paladin with a white feathered head and prominent hooked yellow beak, (3) Ironeye a dark green hooded male archer with a black bandana covering lower face, (4) Duchess a pale young woman with platinum bob haircut and black cloth blindfold and black collar, (5) Raider a huge rugged bearded viking warrior wearing imposing horned helm. Bottom row from left to right: (6) Revenant an eerie pale doll with long platinum hair and white lace headdress and blank eyes, (7) Recluse a white haired sorceress with shadowed eyes under wide dark pointed wizard hat, (8) Executor a mysterious knight in ornate golden samurai armor and full closed gold helmet, (9) Scholar a handsome pale young man with wavy long dark hair and high crimson collar, (10) Undertaker a beautiful stern woman with black nun's veil and black bangs. Cohesive atmospheric dark fantasy character art. Edge to edge tiles, same size, aligned exactly on fifths and halves.
</details>
