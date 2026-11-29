# NODE for iPhone

A native iOS shell around `https://www.node.family`, built with Capacitor. The
app is a web view that opens the dashboard, so every web deploy shows up in
the app straight away. You only need a new TestFlight build when something in
this folder changes (icon, permissions, config, plugins).

This folder is its own npm package. The web app's build, lint and typecheck
ignore it.

## What's here

| Path | What it is |
|---|---|
| `capacitor.config.json` | App ID, name, the URL the app loads, allowed domains |
| `www/offline.html` | Shown when the site can't be reached |
| `ios/App/App.xcodeproj` | The Xcode project |
| `ios/App/App/Info.plist` | Camera, microphone and photo permission texts |
| `ios/App/App/Assets.xcassets` | App icon and splash screen |

- **Bundle ID:** `family.node.app`. Change it in `capacitor.config.json` and
  in Xcode (target App → General) before the first upload; it can't change
  after.
- **Stays in the app:** `node.family` and Stripe Checkout. Any other link
  opens in Safari.

## First run

Needs Xcode (full app, not just command-line tools).

```bash
sudo xcode-select -s /Applications/Xcode.app   # once, after installing Xcode
cd mobile
npm install
npm run open                                   # opens the project in Xcode
```

In Xcode:

1. Settings → Accounts → add your Apple ID.
2. Select the **App** target → Signing & Capabilities → pick your **Team**.
   Leave "Automatically manage signing" on.
3. Pick an iPhone simulator and press Run to try it.

## Ship to TestFlight

1. In [App Store Connect](https://appstoreconnect.apple.com) → Apps → **+** →
   New App. Platform iOS, name "NODE" (or "NODE Camp" if taken), bundle ID
   `family.node.app`, any SKU.
2. In Xcode, choose **Any iOS Device (arm64)** as the destination, then
   Product → **Archive**.
3. In the Organizer window that opens: Distribute App → **TestFlight
   Internal Only** → Distribute.
4. Back in App Store Connect → TestFlight → Internal Testing → create a
   group and add testers. Each tester must first be added under Users and
   Access (up to 100). They get an email and install through the TestFlight
   app.

For each later build, raise the **Build** number in Xcode (target App →
General) before archiving.

## Changing things

After editing `capacitor.config.json` or anything in `www/`:

```bash
npm run sync
```

## Known limits

- **Magic-link login** opens in Safari, not the app, because universal links
  aren't set up yet. Use password login inside the app.
- **No push notifications** yet.
- **Internal TestFlight only.** A public App Store release would need App
  Review, which usually wants more than a wrapped website, and in-app
  donations would have to open in Safari unless NODE is an Apple-approved
  nonprofit.
