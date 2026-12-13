# Nightreign expedition tracker

Open `index.html` to preview the tracker. For GitHub Pages, publish this folder alongside the existing site and open `/NightreignBosses/`. A VPS can serve the same files over HTTPS. No build or server code is needed. The page loads its font and artwork locally.

The site needs `index.html`, `style.css`, `tracker.js`, `sharing.js`, `app.js` and `assets/`. Keep the workbook off the web server. A public site exposes the six first names and starting scores in `tracker.js`. The extra boss is hidden from the page and totals until a viewer turns spoilers on. The setting resets on reload. Someone reading the source can see the boss list.

## Shared progress

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves the static files. [Firebase Realtime Database](https://firebase.google.com/docs/database/rest/retrieve-data#streaming-from-the-rest-api) stores each shared party and streams changes to open browsers.

1. Open the hosted page. Check the starting scores and change any ticks you need. The workbook counts every nonblank mark, including the dash for David against Darkdrift Knight and “Gamer” for Kathryn against Gaping Jaw.
2. One person opens **Share party** and selects **Set up live sharing**. Follow the instructions to create a new, dedicated Realtime Database in the [Firebase console](https://console.firebase.google.com/). Keep the tracker tab open during setup.
3. Click **Copy rules** in the tracker. Publish those rules in the database's Rules tab. They grant access to one randomly generated party path and reject stale writes. Replacing the rules in an existing database could lock other apps out.
4. Paste the root database URL into the tracker and click **Create shared party**. This copies the current progress and shuffle to the database. Use **Copy party link** and send it privately. Everyone should bookmark that exact link and check that **Live sync** appears.
5. Tick players under **Playing** and click **Roll Nightfarers**. Everyone using the same link can edit all players. Locks keep a pick across rolls. **Force unique** prevents repeats and clears any conflicting unlocked picks when switched on.

The plain site URL opens a separate local save. Browser storage belongs to the current site and device. If you have joined a party here before, **Share party** offers a link back to it. Changing the hosting domain requires replacing the part of the invite before `#party=` with the new page address.

Treat the party link and generated rules as edit credentials. Access is by possession of the link, with no sign-in. Keep them out of the repository. To revoke access, remove the party rule in Firebase. Published rules for a new party replace access to the old one. For more detail see [Firebase rule behaviour](https://firebase.google.com/docs/database/security/core-syntax).

<details>
<summary>Hidden row reference (spoilers)</summary>

The extra row starts unchecked. Its weakness column lists two elemental options from the [boss guide](https://www.shacknews.com/article/147834/what-is-dreglord-straghess-weakness-in-elden-ring-nightreign).
</details>

## Artwork

Cinzel is bundled under the [SIL Open Font License](assets/OFL.txt). The illustrations are original interpretations made with the built-in image generator. The source images were compressed to WebP for the page.

<details>
<summary>Image generation prompts</summary>

**assets/limveld.webp**

Ultra wide 3:1 panoramic landscape painting for a narrow website banner in an Elden Ring Nightreign progress tracker. Full bleed original dark fantasy key art, no words, no letters or UI. The entire LEFT 42% of the canvas is ink-black navy negative space of misty dark crags, sky and a few tiny gold motes. On the RIGHT at 72% across, a lone small gothic knight seen from behind, tattered midnight cape streaming to right in the gale, standing on a rocky promontory looking into a huge moonlit landscape. His helmet at 40% height, his feet at 70% height. Behind him a luminous spectral turbulent cerulean blue tempest with delicate curling ribbons of pale electric blue and cyan magic streaking across swirling night clouds, tiny gold fireflies in wind. Distant gothic spires of a vast ruined castle up on crags at 58% across. Another ruined tower and rugged crags on far right. Strong silhouette and painterly detail. Use dramatic chiaroscuro, dark inky edges, ultramarine, icy blue and slate, a few warm gold particles. Heroic, haunting, fine atmospheric texture and depth, expressive brushwork like a sublime romantic oil painting. All main elements within middle horizontal third to allow cropping top and bottom. No text, no border, no logo.

**assets/bosses.webp**

Square contact sheet, strictly a 3 by 3 grid of exactly nine different equal sized SQUARE boss head portraits for the Elden Ring Nightreign boss tracker, seamless tiles aligned on thirds, no gutters, no lines, NO WORDS, NO LETTERS or UI. High quality detailed dark fantasy concept paintings, dynamic expressive tight close-ups of each creature's face filling its own tile, strong silhouette, glowing rim light, with different rich colored mist backgrounds. Highly legible at small size. Row one from left: (1) snarling black and grey wolf with blazing fiery ember mane and red eyes, (2) massive monstrous crocodile-like beast with a huge jaw full of uneven fangs and gold lightning on bronze sky, (3) a luminous turquoise and dark green winged moth scorpion insect monster with huge bulbous eyes. Row two from left: (4) ethereal translucent blue cosmic jellyfish floating with flowing tendrils on electric blue sky, (5) eerie pale bony skeletal horned ram humanoid with yellow eyes on deep golden orange sky, (6) a black armored centaur knight with horned iron helmet and long flowing wild grey hair on purple sky. Row three from left: (7) pale icy spike-covered frost dragon with open maw on icy sky, (8) silver winged valkyrie helmet angel warrior with white wings and red light on crimson sky, (9) enigmatic black helmeted night knight crowned in blue ghostly flame in an indigo storm. Maintain a uniform painterly style across portraits. No frames, no padding, precisely 3 columns 3 rows.

**assets/nightfarers.webp**

Wide landscape 5:2 ratio contact sheet of ten equal square close up portrait icons of the Elden Ring Nightreign Nightfarers in dark fantasy oil painting style. Precisely FIVE columns and TWO rows. NO BORDERS, NO GAPS, NO TEXT, no captions, no letters, no UI. Each portrait is centered, face large to fit in a small circle crop. Moody dramatic rim light, atmospheric backgrounds. Finely detailed with strong silhouettes. Top row from left to right: (1) Wylder a rugged warrior with closed steel helm and long tousled dark hair and a red scarf, (2) Guardian an eagle headed paladin with a white feathered head and prominent hooked yellow beak, (3) Ironeye a dark green hooded male archer with a black bandana covering lower face, (4) Duchess a pale young woman with platinum bob haircut and black cloth blindfold and black collar, (5) Raider a huge rugged bearded viking warrior wearing imposing horned helm. Bottom row from left to right: (6) Revenant an eerie pale doll with long platinum hair and white lace headdress and blank eyes, (7) Recluse a white haired sorceress with shadowed eyes under wide dark pointed wizard hat, (8) Executor a mysterious knight in ornate golden samurai armor and full closed gold helmet, (9) Scholar a handsome pale young man with wavy long dark hair and high crimson collar, (10) Undertaker a beautiful stern woman with black nun's veil and black bangs. Cohesive atmospheric dark fantasy character art. Edge to edge tiles, same size, aligned exactly on fifths and halves.
</details>
