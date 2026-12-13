# Game library

The library is a static site with two storage modes. No build or package install is required. Serve this directory over HTTP for local testing or use your existing HTTPS website. The previous add-game and add-profile URLs still open their respective forms.

The library opens in dark mode. The sun or moon button changes the theme and saves the preference in this browser.

## Preview

Run `python -m http.server 8844 --bind 127.0.0.1` from this directory. The [shared library](http://127.0.0.1:8844/) uses the configured Firebase project `game-list-b3c13`. Use [local preview](http://127.0.0.1:8844/?preview=local) to try changes without connecting to Firebase. Loading the HTML directly from disk will prevent module and data requests.

Local preview starts from [library.json](library.json). It contains the 14 base games, 6 expansions and 3 profiles returned by the old public Apps Script on 13 December 2026. Owners and expansion links use stable IDs. The covers were converted to WebP from the image links in the sheet. The three avatars come from the existing site.

Changes in this mode stay in that browser on that origin. Clearing site data removes them. Favourites are always browser-local. The site makes no requests to Apps Script. New changes in the old spreadsheet will not appear automatically.

## Finding a cover

Enter a game or expansion name and choose **Find cover**. Compare the artwork, select your edition and choose **Use cover**. You can change the search without changing the name in your draft. If a title is missing or ambiguous, paste its BoardGameGeek game link or enter an ID such as `bgg:13`. You can also paste a direct HTTPS image URL into the editor.

The picker checks a small list of known titles in [covers.js](js/covers.js), including Coup: Reformation. Other title searches send the search text to [Wikidata](https://www.wikidata.org/wiki/Property:P2339) to find BoardGameGeek IDs. A game link or ID skips this step. [BoardGamePrices](https://boardgameprices.co.uk/api/plugin) supplies artwork and edition details for those IDs. You can also paste a BoardGamePrices product link to retrieve that particular edition, even if it has no BoardGameGeek ID.

The browser caches catalogue results for an hour. The library saves the chosen image URL in the existing `imageUrl` field, so the artwork depends on the external host remaining available.

## Player counts

Enter the full playable range for each expansion, such as `3–6` for the CATAN extension. The base game card keeps its original count and shows the range of the expansion supporting the most players if that increases the maximum. Open the game to see each expansion’s recorded count.

The player filter also includes a base game when a linked expansion supports the selected group size. The card then shows a qualifying range, accounting for the current owner and playtime filters. Ranges from separate expansions are never combined.

## Connect Firebase

### 1. Open the registered project

Open [game-list-b3c13 in the Firebase console](https://console.firebase.google.com/project/game-list-b3c13/overview). The web app is already registered. The web settings are in [js/firebase-config.js](js/firebase-config.js) and the SDK imports are in [js/cloud.js](js/cloud.js).

### 2. Create the database and publish the rules

Open **Firestore Database → Create database**. Choose **Standard edition**, database ID `(default)` and **Production mode**. For UK users, [London (`europe-west2`)](https://firebase.google.com/docs/firestore/locations) is a nearby region. Check your choice before creating the database because its location is fixed. Leave the database empty for the importer.

In **Firestore Database → Rules**, replace the starter rules with the entire contents of [firestore.rules](firestore.rules) and click **Publish**. These rules make the collection public and let any Google user add or edit records. They deny deletes. Use this file in a dedicated project because replacing the rules also affects any other collections in that database. [Firestore setup](https://firebase.google.com/docs/firestore/quickstart) · [Security rules](https://firebase.google.com/docs/firestore/security/get-started)

### 3. Enable Google sign-in

Open **Authentication → Get started → Sign-in method**. Enable [Google](https://firebase.google.com/docs/auth/web/google-signin), choose a support email and save. Under **Authentication → Settings → Authorized domains**, add `jdwhittall.com`. Include `www.jdwhittall.com` only if that hostname also serves the page.

To sign in on the preview, temporarily add `127.0.0.1` for the preview link above, or `localhost` if you use that instead. Enter the hostname alone, without a scheme, port or path. Remove development hostnames after testing if you no longer need them.

### 4. Import and verify

Open the [shared library](http://127.0.0.1:8844/) before publishing your site. On the empty database screen, select **Original snapshot** or **With browser edits**, then **Import library**. Sign in with Google when prompted. To include preview edits, use the same browser, scheme, host and port where you made them. Import before adding any new records. The import is atomic and refuses to overwrite existing IDs.

For the original snapshot, expect 20 documents under `games` and 3 under `profiles`. Open CATAN and check for four expansions. Refresh after editing to verify that changes persist. Sign out and check that you can browse and that editing prompts you to sign in.

Deploy the updated GameList folder with your usual site workflow. Keep the old spreadsheet as a backup and retire the old Apps Script deployment once you are happy with the switch.

If you see `auth/unauthorized-domain`, check the browser's exact hostname in Authorized domains. If you see `permission-denied`, confirm that the web config points to the same project where you published the rules and that you're signed in with Google for edits.

## Sharing and storage

- Anyone can read all games, notes, ownership, links and profiles. Anyone signed in with Google can add or edit **any** game or profile. A profile is an owner label and has no login credentials. Keep private information out of public fields.
- [Firestore rules](https://firebase.google.com/docs/firestore/security/rules-conditions) enforce the sign-in provider, allowed fields, sizes and record versions. Client deletes are denied. A Google account alone is enough to edit, so this policy also permits strangers with Google accounts to change the collection.
- Reload to see edits from other devices. [Transactions](https://firebase.google.com/docs/firestore/manage-data/transactions) prevent an older version from silently overwriting a newer one. A failed cloud connection shows an error without switching to local preview.
- Images can use HTTPS URLs or bundled image paths. Score sheets require HTTPS. Players and playtime take a whole number or a range such as `2–4`. The playtime filter uses the upper end of the range.
- DM Sans is bundled under the [SIL Open Font License](fonts/OFL.txt). Cover art and avatars retain their original ownership.

## Firestore usage

The first visit downloads the games and profiles, then caches those public records in this browser separately from local preview. Later loads use one [aggregation query](https://firebase.google.com/docs/firestore/query-data/aggregation-queries) per nonempty cached collection to check its record count and sum of versions. These checks [count towards the read quota](https://firebase.google.com/docs/firestore/pricing). There are no background listeners or timed refreshes.

- Unchanged collections need no document downloads. Filtering, opening details, switching tabs, favourites and cover searches use no Firestore reads.
- For new games, the app requests the newest records. For edits, it queries records above version 1, which can include older edits. It verifies the resulting count and version total. Mixed changes, new profiles and mismatches trigger a full read of the affected collection. If browser storage is unavailable, each load reads both collections.
- Saving an unchanged form skips the transaction. A genuine save normally reads and writes one record and updates the cache after commit. A transaction can retry if another editor writes concurrently.

Cache validation relies on the published rules requiring version 1 on creation, a version increment on every edit and no deletes. When editing directly in the Firebase console, increment the record's version too. After restoring a backup or bypassing versioning, remove the affected `gameshelf.cloud.v1.` entries from browser storage or change the cache key version in [cloud.js](js/cloud.js) for all visitors.

## Tests

With Node.js 24, run `node --test tests/*.test.mjs` from this folder. To include the database rules test, start the emulator with `firebase emulators:start --only firestore --project demo-gamelist`. Then run the following in a separate PowerShell terminal.

```powershell
$env:TEST_FIRESTORE = "1"
node --test tests/*.test.mjs
```

The rules test only contacts the loopback emulator. It uses mock identities and writes a new set of test records on each run.
