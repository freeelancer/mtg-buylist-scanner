# MTG Buylist Scanner

Scan your Magic: The Gathering cards with your phone and export a sell list for [Card Kingdom](https://www.cardkingdom.com/).

> **This app is vibecoded.** It was written almost entirely by AI, for personal use. Check prices and card versions yourself before you sell anything.

## What it is for

One thing only: **scan cards, then export a sell list for Card Kingdom.** It is not a collection manager, deck builder or price tracker.

1. Set a minimum buy price, if you want one.
2. Hold each card in front of the camera. The app identifies it, shows what Card Kingdom pays and says **SELL** or **KEEP**.
3. Fix anything it got wrong: the version, foil or non-foil, the quantity, or sell or keep.
4. Export the Card Kingdom upload file and load it into their [CSV importer](https://www.cardkingdom.com/static/csvImport) on a computer.

You can also add cards by name, save and combine lists, and back everything up to a file.

## Selling in Singapore

You can use the same list for **Agora Hobby**. They use the Card Kingdom buylist, but only buy cards with a buy price of **US$0.50 or more**.

Set **Min $** to `0.50` on the Scan screen and leave **Sell all** off. Cards below that are then marked KEEP, unless you choose Sell for them yourself. Confirm the current terms with Agora Hobby before you go.

## Good to know

- **Prices** come from [MTGJSON](https://mtgjson.com/), which republishes Card Kingdom's buy prices daily. The final offer is always the store's.
- **Card condition** is not checked. Stores pay less for played cards.
- **Foils** cannot be detected by the camera. Turn on **Foil** before scanning them.
- **"Check version"** means the app was not sure which printing it saw.
- **The upload file** has not been tested against every set name, so check Card Kingdom's matches before you submit.
- **Android only** for now. It has only been used on a Pixel 8.

## Install

Download the newest APK from [Releases](https://github.com/freeelancer/mtg-buylist-scanner/releases) on your Android phone and open it. Android will ask you to allow installs from your browser. Small updates arrive in the app by themselves.

## Build it yourself

You need Node.js, Java 17 and the Android SDK, plus a phone connected with USB debugging on.

```bash
npm install
npx expo run:android --variant release
```

It is an [Expo](https://expo.dev/) app, and the card database is included.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm run catalog -- --fresh` | Rebuilds the card database from MTGJSON |

## Credits

Card data and prices are from [MTGJSON](https://mtgjson.com/) and card images are from [Scryfall](https://scryfall.com/).

This is an unofficial fan project. It is not affiliated with or endorsed by Card Kingdom, Agora Hobby or Wizards of the Coast. Magic: The Gathering is a trademark of Wizards of the Coast LLC.
