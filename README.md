<p align="center"><img src="assets/icon.svg" width="128" height="128" alt="Forge app icon: a lime lightning bolt on dark navy"></p>

# Forge — Training & Calories

**Forge** is a training-record app that also counts your calories. It takes everything from the best gym apps (the recovery map of Fitbod, the program library of Boostcamp, the training blocks of RP Hypertrophy, the fast logging of Strong and Hevy) and puts it next to a full calorie, food and health tracker, in English, Malay and Chinese.

**New in 1.1** (latest: [v1.1.11](https://github.com/Jy2005ov0/Forge/releases/latest))

- **Fix (1.1.11):** after picking a new picture or video in the exercise form, tapping Save straight away could lose it. Save now waits until it's ready.
- **Create an exercise from a picture or video (1.1.10):** tap *Create from picture or video* in the exercise list and take or pick one. For a video, the phone watches the movement and fills in the form (squat, lunge, push-up, plank, sit-up, glute bridge, curl, shoulder press, lateral raise, jumping jacks, deadlift); if the list already has that exercise, it offers it with your video on it. Any exercise can also get your own picture or video (up to 30 s), shown on its page and as its icon in every list. All on the phone; nothing is uploaded.
- **Fix (1.1.10):** with Large or Extra large text, the top of a full-height sheet (its title and close button) could sit above the screen. Sheets now fit at every text size.
- **Steadier sheets (1.1.9):** every sheet fills its fields the moment it opens, so typing straight away is never wiped or doubled, and a barcode looked up once works offline every time.
- **One layout, two looks (1.1.8):** Volt and Ember now share the same layout (Train's tools as tiles, the same tab bar and spacing) and differ only in colour and type. Notes and text never sit flush against the button, field or card under them.
- **Checked in every language (1.1.8):** the UI scan also covers Ember and flags anything cramped anywhere on a page or sheet, and a new crawl (`e2e/crawl.spec.ts`) taps every button in Chinese and Malay and checks each sheet it opens.
- **A calmer first day (1.1.7):** the "New here?" tip is one line with **Show me** and ✕, and stops by itself after three visits. Until the first food is logged the empty protein, carbs and fat bars stay out of the way, so **Log food** is on screen even on a small phone. The **?** button steps aside while you scroll instead of covering a meal's **+**, and Today opens at the top after setup.
- **Meal ideas that fit the meal (1.1.7):** Food's ideas use this meal's share of what's left ("Ideas for lunch · about 580 kcal"), not the whole day's, and never suggest a plate well over it. Long food names get two lines, so the different "Nasi lemak (with…)" dishes can be told apart.
- **Your goal, your call (1.1.7):** setup no longer pre-picks a goal, and losing or gaining asks for an optional goal weight with the healthy range for your height ("e.g. 57 kg"). Nothing is set for you: Profile offers **Set a goal weight** instead. Everyday screens describe BMI kindly ("Just above healthy (Asian scale)", "Above healthy"); the body check keeps the medical terms.
- **A better first workout (1.1.7):** lifts you've never done start at a suggested weight instead of 0 kg, someone new to the gym starts on 3 full-body days (not a 4-day upper/lower split), sets say "1–2 reps left in the tank" instead of "RIR", and Profile and Train say what will add up instead of showing rows of zeros.
- **Under the hood (1.1.7):** the app's main script is split into smaller files that load side by side and stay cached between updates; the tests run on a fixed day so they don't pass on a Monday and fail on a Thursday; and `npm run e2e:wide` checks every screen with wide fonts like many Android phones use.
- **A new look for every tab (1.1.6):** Today opens with a calorie gauge (what's left in the middle, eaten and burned either side, the sum spelled out), a log bar (search, barcode, Say it, Quick add), meal rows with a ring for each meal's share of the day that open to show their foods, a water card built around the tap-to-drink cup, tiles for workouts, weight and steps, and a 2×2 grid of today's limits. Food has a meal picker ("Snack · 432 kcal left"), four tools (Say it, Build meal, Recipe, New food), a one-tap **+** on every food row and "Fits your kcal" ideas. Train leads with today's plan and a week strip, Plan shows each day with its date and the nutrition plan as a macro donut, and Profile starts with a card for your goal weight and how far you've come.
- **Greets you by name (1.1.6):** Today says "Good morning, Rohana" for "Puan Rohana binti Ismail": titles and the parent's name are left out, and names like "Mei Ling" or "Tan Wei Ming" stay whole.
- **Settings in one place (1.1.6):** a gear on Profile opens Settings: light or dark, the look, text size, watch & band, reminders, language, and backups and reports. Profile is now just about you: body numbers, goal, stats, food you avoid, cycle and family.
- **One way to clock in (1.1.6):** with a plan for today, its card is the one big button; "Free workout" is a quiet row under it. A **check before finishing** a workout with most sets still to do ("You've done 1 of 6 sets…") stops a slip of the finger; a second tap saves it.
- **Simpler for beginners (1.1.6):** no RPE column until you're past "New to the gym", "Plate calculator" spelled out, and activity level isn't pre-picked in setup (with a "Not sure?" hint), since it sets your calorie target. A new user's Today starts without the meal idea card; Customise says how many cards are off.
- **Honest stats (1.1.6):** the first 3 workouts show as "First estimate from 1 of 3 workouts" with bars only, and no "+12 this week" until there's a week to compare.
- **Better meal ideas (1.1.6):** ideas favour protein per calorie and avoid very fatty dishes, more so when you're losing weight.
- **Easier to read and tap (1.1.6):** bigger food list tabs (Recent, Favourites, My Meals, My Foods, Browse) that scroll, taller two- and three-way toggles, slightly larger small text, ingredient names that wrap, and a fade on the Plan split chips that shows there's more. Tips sit under the title instead of over the screen, and toasts clear when you change tabs.
- **Problem report (1.1.6):** if something goes wrong, Settings → Data offers *Send a problem report*: the errors, kept only on your phone, as a text file you choose to share.
- **Faster start (1.1.6):** Food, Train and Plan load when first opened and translations only when you use Malay or Chinese, so the main script is about 27% smaller.

- **Quicker start (1.1.5):** the welcome guide is 3 pages that always fit the screen, setup starts straight at "About you" with empty fields (no made-up 70 kg) and says what's missing, and there's no 13-step tour afterwards. Instead each tab shows a small one-time "New here?" tip with **Show me** for that tab's own short guide.
- **Edit Today (1.1.5):** turn off the cards you don't use (water, check-in, meal idea, body check, limits, workouts) and move the rest up or down. The calorie summary stays first; the log bar and meals are always on.
- **A first weight for new lifts (1.1.5):** an exercise you've never logged suggests where to start from your body weight, sex and experience ("Start around 32.5 kg…"), and **Use** fills the sets.
- **Daily check-in (1.1.5):** sleep stays empty until you set it (no pretend 11 pm–7 am), mood and energy can be saved on their own, and after noon an empty check-in folds to one line.
- **Asian BMI scale explained (1.1.5):** a BMI of 23–25 now says "Overweight on the Asian scale (healthy is under 23)" instead of a bare "Overweight".
- **Smaller fixes (1.1.5):** toasts no longer block taps under them and go away sooner, no "Clocked in" toast, no "· 0 kcal" on exercises before they're done, and Stats explains what it needs when it's empty.
- **Stats:** Strength, Muscle, Endurance and Consistency from 0 to 100 on Profile, worked out from what you log (best lifts against body weight, hard sets a week, cardio minutes, training days and streak), with an overall level, the change over the last week (once there's a week of history; the first 3 workouts show as a first estimate), and a tip for your lowest stat.
- **Watch & band (Android):** connects to Health Connect, where Mi Fitness (Xiaomi Smart Band), Zepp (Amazfit), Huawei, Samsung, Garmin, Fitbit and Apple Watch save their data. Steps, sleep, resting heart rate, weigh-ins and watch workouts (with heart rate) come in; weights you log go out.
- **Live heart rate:** pair a band, watch or chest strap over Bluetooth (the standard heart-rate broadcast) to see your heart rate and zone in workouts, runs and the interval timer. The pairing list includes bands already connected to the phone (a band connected to Mi Fitness stops advertising, so a plain scan can't see it), puts the ones sending heart rate first, and marks the ones that can't (Xiaomi Smart Band 9 / 9 Pro and older have no Heart rate broadcast; the Band 10 and 10 Pro do). Each workout keeps its average, peak and time in 5 zones; Train shows weekly cardio points (goal 150) and resting heart rate.
- **Camera coach:** prop the phone up and Forge recognises squats, lunges, push-ups, plank, sit-ups, glute bridges, curls, shoulder presses, lateral raises, jumping jacks and deadlifts, counts reps and gives form tips. It runs on the phone with MediaPipe Pose (bundled so it works offline at the gym, about 9 MB of the download; loaded only when you open it, on the CPU at up to ~15 frames a second so the app stays responsive); the picture box takes the camera's own shape. Nothing is recorded or uploaded. It can also check a video.
- **Weekly recap card:** on Sunday and Monday, a picture of your week (workouts, time, calories, new records, protein days, weight) to share.
- **Workout buddies:** swap buddy codes with friends to see each other's streaks and workouts, and send a cheer. No accounts or server.
- **Record celebrations:** a new personal record gets a full-screen moment, and Train has a timeline of every record.
- **Smart rest days:** short sleep, low energy or a raised resting heart rate suggest a lighter day or a recovery walk and stretch.
- **Today's plan widget (Android):** today's workout and its exercises, with Start.
- **Recipe builder:** raw ingredients, portions and cooked weight become a food you log by the portion.

**New in Forge**

- **Muscle heat:** a front-and-back body coloured by how recently each muscle was worked and how far it has recovered, with hours until each is ready.
- **Smart workout:** pick 20–75 minutes and a focus (or Auto) and Forge builds a session from recovered muscles still short of sets this week, with the equipment where you train.
- **Programs:** StrongLifts 5×5, Starting Strength, GZCLP, 5/3/1 Boring But Big, PHUL and Reddit PPL. Forge sets every weight and moves it on after each workout.
- **Training blocks:** 4–6 weeks adding a set a week, then a deload; pump, soreness and joint answers tune each day's sets.
- **Set types and RPE:** warm-up, drop set and to-failure sets, and effort (RPE 6–10) for every set.
- **Sets this week:** hard sets per muscle against the range most people grow on.
- **Interval timer:** Tabata, HIIT and EMOM with a big countdown, beeps and spoken cues.
- **Runs:** kilometre splits, a voice coach, run history and best 1/5/10 km times.
- **Lifting profile:** workouts, hours, kg lifted, week streak, a year of training days and your best lifts.
- **Android home-screen widget:** calories left, eaten, burned and protein.
- **Two looks:** Volt (calm lime on ink, the default) and Ember (orange on charcoal), in light and dark.

Plus everything from Forge: calorie counting by search (21,000+ foods), voice or barcode, meal ideas, plans, cycle tracking, run tracking on a street map, family members on one phone, Ramadan fasting and more (see [Features](#features)).

Runs on **iOS and Android** three ways:

- **Native apps**, built with [Capacitor](https://capacitorjs.com) (`ios/` and `android/`). Forge installs as its own app (`com.forgetraining.app`), so it sits next to W.
- **Installable web app (PWA)**. In Safari tap Share → *Add to Home Screen*; in Chrome tap ⋮ → *Install app*. It works offline.
- **Any mobile or desktop browser.**

### Forge's own screens

The Volt look (lime on ink). Profile → Settings (gear) → Look switches to Ember (orange on charcoal). A 2½-minute tour of every feature: [docs/demo/forge-intro.mp4](docs/demo/forge-intro.mp4).

<table><tr><td align="center" width="200"><img src="docs/screenshots/forge/today.png" width="190" alt="Today"><br><sub>Today</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/heat.png" width="190" alt="Muscle heat"><br><sub>Muscle heat</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/train.png" width="190" alt="Train"><br><sub>Train</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/train2.png" width="190" alt="Smart workout, timer and tools"><br><sub>Smart workout, timer and tools</sub></td></tr><tr><td align="center" width="200"><img src="docs/screenshots/forge/food.png" width="190" alt="Food"><br><sub>Food</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/plan.png" width="190" alt="Plan: programs and blocks"><br><sub>Plan: programs and blocks</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/profile.png" width="190" alt="Profile"><br><sub>Profile</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/today2.png" width="190" alt="Today, further down"><br><sub>Today, further down</sub></td></tr><tr><td align="center" width="200"><img src="docs/screenshots/forge/today-light.png" width="190" alt="Light mode"><br><sub>Light mode</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/plan-light.png" width="190" alt="Plan in light mode"><br><sub>Plan in light mode</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/stats.png" width="190" alt="Stats"><br><sub>Stats</sub></td><td align="center" width="200"><img src="docs/screenshots/forge/stats-sheet.png" width="190" alt="What each stat means"><br><sub>What each stat means</sub></td></tr></table>

## Install

📖 **Full step-by-step guide, with troubleshooting: [docs/INSTALL.md](docs/INSTALL.md)**

The short version:

| | Android | iPhone |
|---|---|---|
| **Get the file** | **[Forge.apk](https://github.com/Jy2005ov0/Forge/releases/latest/download/Forge.apk)** from the [latest release](https://github.com/Jy2005ov0/Forge/releases/latest) | **[Forge.ipa](https://github.com/Jy2005ov0/Forge/releases/latest/download/Forge.ipa)** from the [latest release](https://github.com/Jy2005ov0/Forge/releases/latest) |
| **Install** | Open `Forge.apk` on the phone and allow **Install unknown apps** | **No Mac needed:** [Sideloadly](https://sideloadly.io) or [AltStore](https://altstore.io) on a Windows PC or Mac, with your Apple ID (or Xcode on a Mac). On Windows, iTunes and iCloud from Apple's website must be installed for the drivers, but they can't install the app by themselves. |
| **First time** | Allow notifications, and set **Battery → Unrestricted** so reminders and the workout timer keep working | Turn on **Developer Mode** and trust your Apple ID under **VPN & Device Management** |
| **Keep it** | Nothing to do — it doesn't expire | **Renew every 7 days** with a free Apple ID (Sideloadly or AltStore can do it automatically over Wi-Fi). Your data stays. |
| **Update** | Open the new `Forge.apk` → **Update** | Install the new `Forge.ipa` with the same Apple ID |
| **Works** | Everything | Everything except health-app sync: the iPhone app doesn't use Apple Health (Apple only allows it for apps signed by a paid developer account). Live heart rate from a band, watch or strap with heart-rate broadcast works over Bluetooth. |

No install at all: open the web app and use **Add to Home Screen** (Safari) or **Install app** (Chrome). See the [guide](docs/INSTALL.md#no-install-web-app-on-the-home-screen).

Building from source instead: `npm install`, then `npm run ios` (Xcode) or `npm run android` (Android Studio) — see [iOS & Android apps](#ios--android-apps).

### For maintainers: publishing a download

CI builds the Android APK and the unsigned iPhone IPA and attaches both to a GitHub Release, as `Forge.apk` / `Forge.ipa` (so the links above always point at the newest) and as versioned copies. The APK is always signed with the same key ([android/keystore](android/keystore/README.md)), so updates install over older versions.

- **From GitHub (no command line):** **Actions** → **Mobile apps** → **Run workflow**, type a version such as `v1.0.1` in *Publish a GitHub Release*, and run it.
- **From git:**
  ```bash
  git tag v1.0.1
  git push origin v1.0.1
  ```

Forge needs no server: everything runs on the phone. Food search online and barcode lookups use the free, public [Open Food Facts](https://world.openfoodfacts.org) database.

## Screenshots

iPhone in light mode. The Android set, in dark mode, is below it. Regenerate both with `npm run screenshots`.

#### First launch

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/01-intro-guide.jpg" width="190" alt="Welcome guide (with Skip)"><br><sub>Welcome guide (with Skip)</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/02-onboarding-start.jpg" width="190" alt="No sign-up: start with about you"><br><sub>No sign-up: start with about you</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/03-onboarding-about-you.jpg" width="190" alt="Your profile, with a photo"><br><sub>Your profile, with a photo</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/04-onboarding-goal.jpg" width="190" alt="Set your goal"><br><sub>Set your goal</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/05-guided-tour.jpg" width="190" alt="Short guide for each tab"><br><sub>Short guide for each tab</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/06-guides-menu.jpg" width="190" alt="Guides for every part of the app (? button)"><br><sub>Guides for every part of the app (? button)</sub></td>
</tr></table>

#### Today and progress

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/07-today.jpg" width="190" alt="Calories and steps rings, water, streak"><br><sub>Calories and steps rings, water, streak</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/13-water-cup.jpg" width="190" alt="Tap the cup to drink"><br><sub>Tap the cup to drink</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/14-sleep-clock.jpg" width="190" alt="Sleep on a 12-hour clock"><br><sub>Sleep on a 12-hour clock</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/15-calorie-target.jpg" width="190" alt="Set your own calorie target"><br><sub>Set your own calorie target</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/16-swipe-between-tabs.jpg" width="190" alt="Swipe between tabs"><br><sub>Swipe between tabs</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/08-today-meals.jpg" width="190" alt="Daily limits and meals"><br><sub>Daily limits and meals</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/09-edit-food.jpg" width="190" alt="Tap a food to fix or delete it"><br><sub>Tap a food to fix or delete it</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/10-meal-ideas.jpg" width="190" alt="Daily meal ideas"><br><sub>Daily meal ideas</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/11-meal-ideas-settings.jpg" width="190" alt="Meal ideas your way"><br><sub>Meal ideas your way</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/12-weekly-report.jpg" width="190" alt="Weekly report"><br><sub>Weekly report</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/19-progress-weight.jpg" width="190" alt="Weight chart and trend"><br><sub>Weight chart and trend</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/20-progress-water.jpg" width="190" alt="Water history"><br><sub>Water history</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/21-water-cup-size.jpg" width="190" alt="Your own cup or bottle size"><br><sub>Your own cup or bottle size</sub></td>
</tr></table>

#### Food: barcode and search

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/17-barcode-scanner.jpg" width="190" alt="Scan a barcode"><br><sub>Scan a barcode</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/18-barcode-product.jpg" width="190" alt="Packaged food from its barcode"><br><sub>Packaged food from its barcode</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/22-food.jpg" width="190" alt="Food home"><br><sub>Food home</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/23-food-search.jpg" width="190" alt="Search 21,000+ foods"><br><sub>Search 21,000+ foods</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/24-food-health-check.jpg" width="190" alt="Health grade and goal check"><br><sub>Health grade and goal check</sub></td>
</tr></table>

#### Dishes, halal, allergies and dislikes

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/25-customise-dish.jpg" width="190" alt="Change what's in a dish"><br><sub>Change what's in a dish</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/26-halal-filter.jpg" width="190" alt="Hides what you avoid"><br><sub>Hides what you avoid</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/27-halal-warning.jpg" width="190" alt="Halal / allergy warning"><br><sub>Halal / allergy warning</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/28-meal-builder.jpg" width="190" alt="Build your own meal"><br><sub>Build your own meal</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/48-foods-i-dont-eat.jpg" width="190" alt="Foods you don't eat, left out of plans"><br><sub>Foods you don't eat, left out of plans</sub></td>
</tr></table>

#### Gym

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/29-train.jpg" width="190" alt="Train and personal records"><br><sub>Train and personal records</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/30-exercise-library.jpg" width="190" alt="An icon for every exercise"><br><sub>An icon for every exercise</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/31-exercise-detail.jpg" width="190" alt="Real photos: start and end position"><br><sub>Real photos: start and end position</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/32-create-exercise.jpg" width="190" alt="Create your own exercise"><br><sub>Create your own exercise</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/33-workout-rest-timer-record.jpg" width="190" alt="Rest timer, last time and a new record"><br><sub>Rest timer, last time and a new record</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/34-clock-out.jpg" width="190" alt="Clock out"><br><sub>Clock out</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/35-workout-done-records.jpg" width="190" alt="Share a workout"><br><sub>Share a workout</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/36-gym-tools.jpg" width="190" alt="Plates, 1-rep max, warm-ups"><br><sub>Plates, 1-rep max, warm-ups</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/37-run-tracker.jpg" width="190" alt="Run tracking on a street map"><br><sub>Run tracking on a street map</sub></td>
</tr></table>

#### Plan and body check

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/38-training-plan.jpg" width="190" alt="Training split"><br><sub>Training split</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/39-plan-press-and-hold.jpg" width="190" alt="Hold and drag to reorder your week"><br><sub>Hold and drag to reorder your week</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/40-exercise-from-plan.jpg" width="190" alt="Tap a plan exercise to see how"><br><sub>Tap a plan exercise to see how</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/41-nutrition-plan.jpg" width="190" alt="Calorie and macro targets"><br><sub>Calorie and macro targets</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/42-sample-day.jpg" width="190" alt="A sample day to log"><br><sub>A sample day to log</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/43-meal-planner.jpg" width="190" alt="Weekly meal planner"><br><sub>Weekly meal planner</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/44-body-check-bmi.jpg" width="190" alt="BMI calculator"><br><sub>BMI calculator</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/45-body-check-advice.jpg" width="190" alt="What to train and eat"><br><sub>What to train and eat</sub></td>
</tr></table>

#### Profile, family, Ramadan and languages

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/46-profile.jpg" width="190" alt="Profile and appearance"><br><sub>Profile and appearance</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/47-profile-allergies-fasting.jpg" width="190" alt="Allergies, halal and fasting"><br><sub>Allergies, halal and fasting</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/49-profile-reminders-language.jpg" width="190" alt="Settings: reminders, language, export"><br><sub>Settings: reminders, language, export</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/53-switch-person.jpg" width="190" alt="Family members on one phone"><br><sub>Family members on one phone</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/70-swipe-photo-to-switch.jpg" width="190" alt="Swipe your photo down to switch person"><br><sub>Swipe your photo down to switch person</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/54-ramadan-today.jpg" width="190" alt="Ramadan: countdown to iftar"><br><sub>Ramadan: countdown to iftar</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/55-ramadan-meals.jpg" width="190" alt="Sahur, Iftar and Moreh"><br><sub>Sahur, Iftar and Moreh</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/69-ramadan-haid.jpg" width="190" alt="Ramadan: haid days and fasts to replace"><br><sub>Ramadan: haid days and fasts to replace</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/56-language-malay.jpg" width="190" alt="Bahasa Melayu"><br><sub>Bahasa Melayu</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/57-language-chinese.jpg" width="190" alt="中文"><br><sub>中文</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/58-exercise-chinese.jpg" width="190" alt="Exercises in Chinese"><br><sub>Exercises in Chinese</sub></td>
</tr></table>

#### Cycle

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/50-profile-cycle.jpg" width="190" alt="Cycle tracking settings"><br><sub>Cycle tracking settings</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/51-cycle-today.jpg" width="190" alt="Cycle day, phase and tips"><br><sub>Cycle day, phase and tips</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/52-period-calendar.jpg" width="190" alt="Period calendar"><br><sub>Period calendar</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/59-period-late-advice.jpg" width="190" alt="Advice when a period is late"><br><sub>Advice when a period is late</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/60-cycle-patterns-swaps.jpg" width="190" alt="Symptom heads-up and craving swaps"><br><sub>Symptom heads-up and craving swaps</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/61-cycle-symptoms.jpg" width="190" alt="Log flow and symptoms"><br><sub>Log flow and symptoms</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/62-cycle-food-idea.jpg" width="190" alt="Food that helps, picked for your symptoms"><br><sub>Food that helps, picked for your symptoms</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/63-cycle-history.jpg" width="190" alt="Cycle history and health check"><br><sub>Cycle history and health check</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/64-cycle-fertile-window.jpg" width="190" alt="Fertile window (not birth control)"><br><sub>Fertile window (not birth control)</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/65-cycle-pill.jpg" width="190" alt="Birth-control pill with break week"><br><sub>Birth-control pill with break week</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/66-cycle-training.jpg" width="190" alt="Training by cycle phase"><br><sub>Training by cycle phase</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/67-cycle-settings.jpg" width="190" alt="Cycle extras and privacy lock"><br><sub>Cycle extras and privacy lock</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/ios/68-cycle-privacy-lock.jpg" width="190" alt="PIN lock on a shared phone"><br><sub>PIN lock on a shared phone</sub></td>
</tr></table>

<details>
<summary><b>Android · dark mode</b> (tap to open)</summary>

#### First launch

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/01-intro-guide.jpg" width="190" alt="Welcome guide (with Skip)"><br><sub>Welcome guide (with Skip)</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/02-onboarding-start.jpg" width="190" alt="No sign-up: start with about you"><br><sub>No sign-up: start with about you</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/03-onboarding-about-you.jpg" width="190" alt="Your profile, with a photo"><br><sub>Your profile, with a photo</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/04-onboarding-goal.jpg" width="190" alt="Set your goal"><br><sub>Set your goal</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/05-guided-tour.jpg" width="190" alt="Short guide for each tab"><br><sub>Short guide for each tab</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/06-guides-menu.jpg" width="190" alt="Guides for every part of the app (? button)"><br><sub>Guides for every part of the app (? button)</sub></td>
</tr></table>

#### Today and progress

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/07-today.jpg" width="190" alt="Calories and steps rings, water, streak"><br><sub>Calories and steps rings, water, streak</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/13-water-cup.jpg" width="190" alt="Tap the cup to drink"><br><sub>Tap the cup to drink</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/14-sleep-clock.jpg" width="190" alt="Sleep on a 12-hour clock"><br><sub>Sleep on a 12-hour clock</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/15-calorie-target.jpg" width="190" alt="Set your own calorie target"><br><sub>Set your own calorie target</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/16-swipe-between-tabs.jpg" width="190" alt="Swipe between tabs"><br><sub>Swipe between tabs</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/08-today-meals.jpg" width="190" alt="Daily limits and meals"><br><sub>Daily limits and meals</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/09-edit-food.jpg" width="190" alt="Tap a food to fix or delete it"><br><sub>Tap a food to fix or delete it</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/10-meal-ideas.jpg" width="190" alt="Daily meal ideas"><br><sub>Daily meal ideas</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/11-meal-ideas-settings.jpg" width="190" alt="Meal ideas your way"><br><sub>Meal ideas your way</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/12-weekly-report.jpg" width="190" alt="Weekly report"><br><sub>Weekly report</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/19-progress-weight.jpg" width="190" alt="Weight chart and trend"><br><sub>Weight chart and trend</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/20-progress-water.jpg" width="190" alt="Water history"><br><sub>Water history</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/21-water-cup-size.jpg" width="190" alt="Your own cup or bottle size"><br><sub>Your own cup or bottle size</sub></td>
</tr></table>

#### Food: barcode and search

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/17-barcode-scanner.jpg" width="190" alt="Scan a barcode"><br><sub>Scan a barcode</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/18-barcode-product.jpg" width="190" alt="Packaged food from its barcode"><br><sub>Packaged food from its barcode</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/22-food.jpg" width="190" alt="Food home"><br><sub>Food home</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/23-food-search.jpg" width="190" alt="Search 21,000+ foods"><br><sub>Search 21,000+ foods</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/24-food-health-check.jpg" width="190" alt="Health grade and goal check"><br><sub>Health grade and goal check</sub></td>
</tr></table>

#### Dishes, halal, allergies and dislikes

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/25-customise-dish.jpg" width="190" alt="Change what's in a dish"><br><sub>Change what's in a dish</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/26-halal-filter.jpg" width="190" alt="Hides what you avoid"><br><sub>Hides what you avoid</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/27-halal-warning.jpg" width="190" alt="Halal / allergy warning"><br><sub>Halal / allergy warning</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/28-meal-builder.jpg" width="190" alt="Build your own meal"><br><sub>Build your own meal</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/48-foods-i-dont-eat.jpg" width="190" alt="Foods you don't eat, left out of plans"><br><sub>Foods you don't eat, left out of plans</sub></td>
</tr></table>

#### Gym

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/29-train.jpg" width="190" alt="Train and personal records"><br><sub>Train and personal records</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/30-exercise-library.jpg" width="190" alt="An icon for every exercise"><br><sub>An icon for every exercise</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/31-exercise-detail.jpg" width="190" alt="Real photos: start and end position"><br><sub>Real photos: start and end position</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/32-create-exercise.jpg" width="190" alt="Create your own exercise"><br><sub>Create your own exercise</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/33-workout-rest-timer-record.jpg" width="190" alt="Rest timer, last time and a new record"><br><sub>Rest timer, last time and a new record</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/34-clock-out.jpg" width="190" alt="Clock out"><br><sub>Clock out</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/35-workout-done-records.jpg" width="190" alt="Share a workout"><br><sub>Share a workout</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/36-gym-tools.jpg" width="190" alt="Plates, 1-rep max, warm-ups"><br><sub>Plates, 1-rep max, warm-ups</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/37-run-tracker.jpg" width="190" alt="Run tracking on a street map"><br><sub>Run tracking on a street map</sub></td>
</tr></table>

#### Plan and body check

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/38-training-plan.jpg" width="190" alt="Training split"><br><sub>Training split</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/39-plan-press-and-hold.jpg" width="190" alt="Hold and drag to reorder your week"><br><sub>Hold and drag to reorder your week</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/40-exercise-from-plan.jpg" width="190" alt="Tap a plan exercise to see how"><br><sub>Tap a plan exercise to see how</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/41-nutrition-plan.jpg" width="190" alt="Calorie and macro targets"><br><sub>Calorie and macro targets</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/42-sample-day.jpg" width="190" alt="A sample day to log"><br><sub>A sample day to log</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/43-meal-planner.jpg" width="190" alt="Weekly meal planner"><br><sub>Weekly meal planner</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/44-body-check-bmi.jpg" width="190" alt="BMI calculator"><br><sub>BMI calculator</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/45-body-check-advice.jpg" width="190" alt="What to train and eat"><br><sub>What to train and eat</sub></td>
</tr></table>

#### Profile, family, Ramadan and languages

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/46-profile.jpg" width="190" alt="Profile and appearance"><br><sub>Profile and appearance</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/47-profile-allergies-fasting.jpg" width="190" alt="Allergies, halal and fasting"><br><sub>Allergies, halal and fasting</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/49-profile-reminders-language.jpg" width="190" alt="Settings: reminders, language, export"><br><sub>Settings: reminders, language, export</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/53-switch-person.jpg" width="190" alt="Family members on one phone"><br><sub>Family members on one phone</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/70-swipe-photo-to-switch.jpg" width="190" alt="Swipe your photo down to switch person"><br><sub>Swipe your photo down to switch person</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/54-ramadan-today.jpg" width="190" alt="Ramadan: countdown to iftar"><br><sub>Ramadan: countdown to iftar</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/55-ramadan-meals.jpg" width="190" alt="Sahur, Iftar and Moreh"><br><sub>Sahur, Iftar and Moreh</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/69-ramadan-haid.jpg" width="190" alt="Ramadan: haid days and fasts to replace"><br><sub>Ramadan: haid days and fasts to replace</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/56-language-malay.jpg" width="190" alt="Bahasa Melayu"><br><sub>Bahasa Melayu</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/57-language-chinese.jpg" width="190" alt="中文"><br><sub>中文</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/58-exercise-chinese.jpg" width="190" alt="Exercises in Chinese"><br><sub>Exercises in Chinese</sub></td>
</tr></table>

#### Cycle

<table><tr>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/50-profile-cycle.jpg" width="190" alt="Cycle tracking settings"><br><sub>Cycle tracking settings</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/51-cycle-today.jpg" width="190" alt="Cycle day, phase and tips"><br><sub>Cycle day, phase and tips</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/52-period-calendar.jpg" width="190" alt="Period calendar"><br><sub>Period calendar</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/59-period-late-advice.jpg" width="190" alt="Advice when a period is late"><br><sub>Advice when a period is late</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/60-cycle-patterns-swaps.jpg" width="190" alt="Symptom heads-up and craving swaps"><br><sub>Symptom heads-up and craving swaps</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/61-cycle-symptoms.jpg" width="190" alt="Log flow and symptoms"><br><sub>Log flow and symptoms</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/62-cycle-food-idea.jpg" width="190" alt="Food that helps, picked for your symptoms"><br><sub>Food that helps, picked for your symptoms</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/63-cycle-history.jpg" width="190" alt="Cycle history and health check"><br><sub>Cycle history and health check</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/64-cycle-fertile-window.jpg" width="190" alt="Fertile window (not birth control)"><br><sub>Fertile window (not birth control)</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/65-cycle-pill.jpg" width="190" alt="Birth-control pill with break week"><br><sub>Birth-control pill with break week</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/66-cycle-training.jpg" width="190" alt="Training by cycle phase"><br><sub>Training by cycle phase</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/67-cycle-settings.jpg" width="190" alt="Cycle extras and privacy lock"><br><sub>Cycle extras and privacy lock</sub></td>
<td align="center" valign="top" width="200"><img src="docs/screenshots/android/68-cycle-privacy-lock.jpg" width="190" alt="PIN lock on a shared phone"><br><sub>PIN lock on a shared phone</sub></td>
</tr></table>

</details>

## Features

| | |
|---|---|
| **Food search** | 21,000+ foods: 4,821 core dishes and ingredients (per 100 g, from USDA, UK CoFID and the Malaysian Food Composition Database), including vegetables, fruits, meat and poultry cuts, seafood, dairy, grains and dishes from Asia, Europe, the Americas, the Middle East and Africa, with Malay and Chinese names for search, plus 8,026 more loaded on first search (Malaysian regional dishes, kuih, restaurant-chain menus such as McDonald's, KFC, Starbucks and Tealive, Malaysian supermarket brands, kopitiam and bubble-tea drinks, desserts, snacks, sauces, ready meals, vegetarian and fitness foods, dishes from every region, and 432 Indian ingredients from the Indian Food Composition Tables 2017), plus the full 8,789-food USDA SR28 database, across 26 cuisines and groups: Malaysian, Chinese, Japanese, Korean, Thai & Vietnamese, Indian, Middle Eastern, Italian, Mexican & Latin American, American & British, European and African & Caribbean, plus everyday staples. Typing 3+ letters also searches **Open Food Facts** (millions of packaged products, no key needed). |
| **Meal builder** | Combine any foods and quantities. See live totals, a health grade (A–E) and whether it fits your goal. Then log it or save it to reuse later. |
| **Custom foods** | Copy any nutrition label into *My Foods*. |
| **Health check** | Every food and meal gets a 0–100 score (protein and fibre per calorie versus sugar, saturated fat and sodium) plus a verdict against what you still have left today. |
| **Muscle heat** | A front-and-back body on Train coloured by how hard each muscle worked recently: ember red just after, amber while it recovers, grey when it's ready (about 3 days for big muscles, 2 for small ones). Every muscle's recovery % and hours until it's ready. |
| **Smart workout** | Pick 20, 30, 45, 60 or 75 minutes and Auto, full body, push, pull, legs, upper or lower. Forge picks recovered muscles that are still short of sets this week, uses what's there where you train (barbells and machines at a gym, dumbbells, or bodyweight at home), puts compound lifts first and starts each lift at the weight progressive overload suggests. Shuffle for another mix. |
| **Programs** | StrongLifts 5×5, Starting Strength, GZCLP, 5/3/1 Boring But Big, PHUL and Reddit PPL. Starting weights are filled in from your records. Linear lifts go up 2.5 kg (5 kg for squats and deadlifts) after a workout where every set hit its reps, and drop 10% after three misses in a row; 5/3/1 waves over 4 weeks from a training max of 90% of your best single, which rises every cycle. While you follow one, Train shows its next workout with every weight set. |
| **Training blocks** | 4, 5 or 6 weeks: one more set per lift each week (up to three), then a deload at half the sets. After each planned workout, three taps (pump, soreness, joints) add or remove a set for that day for the rest of the block. |
| **Set types and RPE** | Tap a set's number to make it a warm-up (W), drop set (D) or set to failure (F); working sets are numbered on their own, and a set followed by a drop set skips the rest timer. Pick an effort (RPE 6–10) for any set. |
| **Sets this week** | Hard sets per muscle in the last 7 days, against the ranges most lifters grow on (about 10–20 for big muscles), with helper muscles counting half. |
| **Interval timer** | Tabata, HIIT 40/20 and 30/30, EMOM, or your own work, rest and rounds. A big countdown ring, beeps for the last 3 seconds, spoken cues, pause and skip; the screen stays on; saved as a HIIT workout. |
| **Run splits, voice coach and history** | A time for every kilometre (moving time), a voice coach that reads out distance, time and the last kilometre's pace, and your runs with route sketches, splits and best 1, 5 and 10 km times. |
| **Stats** | On Profile: Strength (best chest, back, legs and shoulder lifts against body weight, last 4 months), Muscle (hard sets a week), Endurance (cardio minutes) and Consistency (training days and week streak), each 0–100, with an overall level and the change over the last week. Tap for what each means and how to raise it. |
| **Lifting profile** | On Profile: workouts, hours, kilograms lifted and your week streak; a year of training days; and your five best lifts with estimated 1-rep max. |
| **Home-screen widget (Android)** | Calories left today, eaten, burned and protein, updated as you log. Tap it to open Forge. |
| **Clock in / out** | A live timer and calorie counter for your gym session. Log sets (kg × reps), cardio minutes and volume. |
| **Exercise database** | 6,231 entries. 1,375 hand-picked strength, stretching, plyometric, Olympic and strongman exercises with muscles, equipment and form cues — 763 of them from the public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db) with step-by-step *How to do it* instructions — plus 4,292 variations of the main lifts (barbell, dumbbell, cable, machine, kettlebell, Smith machine, band or bodyweight; flat, incline or decline; wide, close, neutral or reverse grip; standing, seated or kneeling; one arm or leg at a time; paused, slow-tempo or 1½ reps), each named in English, Malay and Chinese, and 572 cardio, sport, class, dance, outdoor, water-sport, martial-art and everyday activities with MET values from the 2024 Compendium of Physical Activities. Not in the list? **Create your own exercise** (name, strength or cardio, main muscle, equipment or how hard it is, and a note): it gets calories like similar exercises, works with sets, rest timer, records and the Dynamic Island, shows up when swapping plan exercises for its muscle group, and can be renamed (past workouts follow) or deleted (past workouts stay). |
| **Body check (BMI)** | Enter your height and weight to get your BMI (body mass index) on an Asia-Pacific gauge and your healthy weight range. You also get a recommended goal, training split and cardio, calorie and protein targets, and foods to eat and limit. *Use this plan* applies it in one tap. |
| **? guides** | The round **?** button opens a menu of guides: a 13-step *Quick tour* plus a full guide for each part of the app (Today, Food, Train, Plan, Profile and family, and Cycle for women). Each step highlights the feature it explains, gliding smoothly from one to the next; steps for features you haven't set up are skipped. Instead of a tour straight after sign-up, each tab shows a one-time "New here?" tip that opens its own guide, and the guides work on every screen size. |
| **Training plans** | Body-part split (Chest / Back / Legs / Shoulders / Arms), Chest & Tri · Back & Bi · Legs, Push-Pull-Legs, Arnold split, Upper/Lower, Glutes & legs focus, Full Body, or **your own split** (pick the muscle groups for each day), for 2–6 days a week. Choose where you train (gym, dumbbells or home) and the plan only uses exercises you can do there. **Swap** any exercise for another that works the same muscles, or **swipe one left** to take it out of the day (with Undo, and a tap puts it back later). Sets, reps, rest and RIR follow your goal and experience. **Press and hold** a day or an exercise and drag it to put your week (shoulders before legs…) and each day's exercises in your own order, and tap any exercise to see its pictures, muscles and how to do it. Start any day with one tap. |
| **Live Activity (iPhone)** | While clocked in, the workout shows on the Lock Screen and in the Dynamic Island (iPhone 14 Pro and newer): a running timer, the exercise in progress, sets and calories, and a rest countdown between sets. iOS 16.2 or newer. |
| **Nutrition plan** | Calorie target (Mifflin-St Jeor × activity, ±goal), protein/carb/fat targets, foods to eat and limit, a sample day scaled to your target, and tips on meal timing. Supports halal, vegetarian and vegan diets. |
| **Your own calorie target** | Keep the target worked out from your body and goal, or set your own on a slider or by typing it (Profile, or tap *Daily target* on Today). The suggestion stays in view with a one-tap *Use it*, a warning shows below a safe minimum, and protein, carbs, fat, meal ideas and meal plans all follow it. |
| **Barcode scanner** | Point the camera at a packaged food (EAN/UPC) or type the number. The product's nutrition comes from Open Food Facts; unknown products can be added as a new food. |
| **Daily meal ideas** | A card on Today suggests a real dish for each meal still ahead (breakfast, lunch, dinner, snack — or sahur, iftar and moreh), sized to the calories and protein you have left, with a reason ("38 g protein towards your 120 g goal", "You often have this"). **Log it** in one tap, **Another idea** to swap, 👍 to see a dish more often, 👎 to never see it again. Settings: style (balanced, high protein, lower carb, light, more plants), cuisines (Malaysian, Chinese, Indian, Japanese, Korean, Thai & Vietnamese, Western, Middle Eastern, Mexican, African & Caribbean…), variety (my usual foods, a mix, something new) and no spicy food. It learns from likes, swaps and what you log, and always respects allergies, halal, vegetarian, vegan and foods you don't eat. Works offline. |
| **Progress** | Log your weight and see a chart with your weekly trend and whether it's on pace for your goal. Water against a goal of ~35 ml per kg, and 7-day charts. Body measurements (waist, neck, hips, chest, arm, thigh) with a US Navy body-fat estimate and charts, and progress photos kept only on the phone with a before/after slider. |
| **Steps** | Counted by the phone's own motion sensor (no Apple Health or Google Fit needed), with a daily goal, shown as a ring beside the calorie ring; walking calories can be added to the day's budget. |
| **Faster logging** | Quick add (just calories), say or type a meal in English, Malay or Chinese ("dua roti canai dan teh tarik"), copy yesterday's meal with Undo, and starred favourites. Barcodes scanned once work offline. |
| **Daily habits** | Morning check-in — drag the moon and sun on a 12-hour sleep clock to your bedtime and wake-up, then mood and energy — with a sleep-and-training insight, and supplements or medicine with reminders and a tick-off list. |
| **Weekly report** | The last 7 days against your targets: averages, best and toughest day, workouts, water, steps and sleep, and the one thing to work on next week. |
| **Training tools** | Routines with supersets, warm-up sets, plate calculator, 1-rep max calculator, strength charts per lift, a 12-week workout calendar, and GPS run/walk tracking (see below). |
| **Meal planner** | Plan the week's meals, log a planned meal in one tap, and share a grocery list. |
| **Pregnancy & breastfeeding** | Raises calorie and protein targets by trimester and pauses any weight-loss deficit. |
| **Badges & challenges** | Badges for streaks, protein, water, workouts and runs; challenges such as 7 days hitting protein or a month without sugary drinks. |
| **Larger text** | Normal, large and extra large text sizes. |
| **Swipe between tabs** | Swipe left or right anywhere on a screen to go to the next or previous tab, as well as tapping the tab bar. It works like turning pages: the screens either side are laid out ahead of time just off the edge, so the next one moves in with your finger and simply settles into place when you let go. Scrolling, chip rows, swipe-to-delete and press-and-hold keep working as before. |
| **Streaks** | A logging streak on Today and a weekly gym streak in Progress. |
| **Reminders** | Meal, water and gym-day reminders at times you choose (in the iPhone and Android apps). |
| **Clock in/out from your watch** | Gym reminders carry a **Clock in** button and a running workout shows a **Clock out** button. Both appear on a paired **Apple Watch** or **Wear OS** watch, because the watch mirrors the phone's notifications. |
| **Rest timer** | Finishing a set starts a countdown from your plan's rest time (+15 s or skip). The phone and watch buzz when it's over, even with the screen off. |
| **Personal records & progressive overload** | Best lifts with estimated 1-rep max. Each exercise shows last time's sets and what to do today ("Hit 10 reps on every set — try 42.5 kg"), and plan workouts start pre-filled with that weight. A new record gets a toast. |
| **Halal & allergen filters** | Pick allergies (peanuts, tree nuts, shellfish, fish, milk, egg, gluten, soy, sesame). Foods that usually contain them — or pork and alcohol on a halal diet, or meat on a vegetarian one — are hidden from search (one tap shows them), flagged with a warning, and left out of your meal plan. |
| **Ramadan & 16:8 fasting** | Ramadan mode turns meals into Sahur, Iftar and Moreh, counts down to iftar or the end of sahur, uses a gentler 15% deficit, and builds a sample day around dates at iftar. 16:8 mode shows when your eating window opens and closes. |
| **Cycle tracking** | For women, off until turned on in Profile. Tap the days of each period on a **period calendar** (past ones too); Forge learns your cycle and period length, shows the cycle day and phase on Today with a training and food tip for that phase (e.g. heavier lifts in the follicular phase, iron-rich food during your period, a little extra appetite and water weight in the luteal phase), predicts the next period, shows the predicted days on the calendar, and offers a one-tap *Started today* when it's due or late. **When a period is late**, *What to do* explains what it can mean and what to do, by how late it is (a few days, 5+ days, 2+ weeks, 3 months), points out anything in your own logs that can delay a period (eating well under your target, quick weight loss, hard training, a low BMI, fasting, irregular cycles), lists other common reasons, and says when to see a doctor straight away. Optional reminder two days before and on the day. Estimates only — not medical advice or contraception. |
| **Flow and symptoms** | Log flow (spotting to heavy) and symptoms (cramps, headache, bloating, tender breasts, back pain, acne, tiredness, low mood, cravings, nausea) from the cycle card. Once a symptom comes at the same point in two or more cycles, Forge shows the pattern ("Headache: usually 2 days before your period") and gives a heads-up a day or two ahead. |
| **Food that helps** | Pick heavy flow or a symptom and a *Food that helps* card pops up, like the meal ideas: one food with its portion, calories and why it helps (iron-rich food with vitamin C for heavy flow, ginger and magnesium for cramps, plain food for nausea…), **Log it** in one tap or **Another idea** for the next one, 6–9 foods for each symptom. With several symptoms, the one just picked comes first and the others are a chip away. Each also says what to cut back on, and when to see a doctor instead (e.g. soaking through a pad every hour). Foods that clash with your diet or allergies are left out. |
| **Cycle history and health check** | Average cycle length, range and whether it's regular, a bar for each recent cycle, your symptom patterns, and *Worth mentioning to a doctor* when cycles are often under 21 or over 35 days, vary by 8+ days, periods last over 7 days, flow is heavy for several days, there's bleeding between periods or no period for 90 days. Cycles, flow and symptoms are included in the PDF report and CSV export. |
| **Fertile window** | Optional (Profile → Cycle): the estimated fertile days and likely ovulation on the calendar and the cycle card. Clearly an estimate, **not birth control**. |
| **Training and food by phase** | Train shows a tip for the phase (go by feel on period days, push in the follicular phase, steady in the luteal phase) and, around a period, *Start today's plan lighter (80%)*. Optionally +150 kcal a day in the luteal phase; meal ideas favour iron-rich dishes on period days; *Smart swaps* for cravings; period bands on the weight chart with a note on water weight. |
| **Birth-control pill** | Pack start, active days (21–28) and break or placebo days: Today shows the pack day with a *Taken* tick, or the break week, and a daily reminder that stays quiet during the break. |
| **Privacy lock** | A 4-digit PIN (stored only as a salted hash) hides the cycle card, calendar, pill and training tips on a shared phone. It locks again when you leave the app, after five minutes, or when someone else's profile is used. Forgot it? The only way in is to erase the cycle data. |
| **Ramadan: fasts to replace** | With Ramadan mode on, a period day shows *Not fasting today · haid*, sahur and iftar reminders rest, and the day is added to **Fasts to replace** (qada). Add fasts missed for illness or travel by hand, tick off each one you replace, and get a Sunday and Wednesday evening reminder to fast the next day. |
| **Run and walk tracking** | A real street map (OpenStreetMap) with your route drawn as you go, a blue dot for where you are and a GPS signal chip (*Waiting for GPS* / *Weak* / *OK* / *Good*). Distance, time, **pace now** (last 30 seconds), average pace and calories. Keeps tracking with the screen locked or the phone in your pocket (Android shows a *Run in progress* notification), on any tab, and even if the app is closed and reopened. **Auto-pause** stops the clock when you stand still. Readings are smoothed and poor or impossible ones dropped, so a straight road isn't counted as a zig-zag. The map needs internet; the route records without it and stays on your phone. |
| **Family members** | Several people can share one phone (Profile → People → *Add a person*). Each person has their own profile and photo, plan, food log, workouts, weight, water and cycle; theme and language are shared. Switch from Profile, or tap your photo on Today to see everyone. **Swipe your photo down** on Today to switch straight to the next person: their photo drops into place as you pull. |
| **Exercise pictures** | Every exercise has its own icon: a drawn figure of the movement for gym exercises (bench press, squat, deadlift, pull-up, curl, plank… 38 in all) and an icon of the sport for activities (badminton, futsal, swimming, boxing, yoga, gardening… 110 more). Tap an exercise to see real photos of its start and end position, fading into each other, for 1,000+ gym exercises (from the public-domain [free-exercise-db](https://github.com/yuhonas/free-exercise-db)). Names, form tips and step-by-step instructions follow the app language (English, Malay, Chinese). |
| **Fix a mistake** | Tap any food you logged to change the amount (the calories follow), move it to another meal, or delete it. Swiping a food left, or tapping its bin, deletes it too. Every delete offers **Undo**. |
| **Foods I don't eat** | Tap a group (vegetables, beef, chicken, pork, lamb, seafood, mushrooms, spicy food) or type it your way — "I don't eat vege", "tak makan sayur", "不吃牛肉", "durian". The meal plan and food suggestions leave them out and make up the calories with other foods (fruit takes the place of vegetables). It's a preference, not an allergy, so those foods can still be searched and logged. |
| **Water your way** | Tap the cup to drink: the water drains as the cup is counted, then the cup fills back up. Hold it to take a cup back, or Undo. Each tap is your own cup or bottle size (100 ml to 1 L, or any amount you type), and a one-off amount can be added too. |
| **No sign-up** | Create a profile (with an optional picture from your photo library) and start — no email or password. Data stays on the phone. |
| **Backup & restore** | Save everyone's data to one file and restore it on a new phone, from Profile → Settings or the first setup page. |
| **Export & share** | Export everything as CSV, or a 30-day PDF report for a coach or doctor. Share a finished workout as an image card. |
| **Languages** | English, Bahasa Melayu and 中文 (Simplified Chinese), switchable in Profile → Settings. |

## Design

The UI follows [emilkowalski/skills → apple-design](https://github.com/emilkowalski/skills/tree/main/skills/apple-design):

- System font, size-specific tracking, grouped inset lists and large titles. iOS system colours for light and dark mode.
- Translucent `backdrop-filter` tab bar and toasts.
- Critically damped springs (Motion) by default. Bottom sheets track the finger 1:1, rubber-band at the top, and use Apple's momentum projection to decide whether a flick dismisses them.
- Buttons respond on press (`scale(0.97)`), tabs switch on pointer-down, and haptics fire only for meaningful events (clock in/out, logging, a completed set).
- Undo for slips instead of confirmation dialogs. Confirmations are kept for destructive actions only.
- Respects `prefers-reduced-motion`, `prefers-reduced-transparency` and `prefers-contrast`.

## No sign-up, data on the phone

There are no accounts. On first launch you go from the short guide straight to creating your profile: name, sex, age, height, weight, an optional **profile picture** from the photo library, then goal, activity, experience and diet. Everything is stored on the phone (and in iOS/Android storage the OS doesn't clear) and works offline.

- **Back up to a file** (Profile → Settings → Data) saves everyone's data — every family member's profile, photo, logs, workouts, weight and cycle — into one `Forge-backup-YYYY-MM-DD.json` file, shared or saved wherever you like.
- **Restore from a file** brings a backup back, from Profile → Settings or from the first setup page on a new phone ("Have a backup? Restore it"), so moving phones doesn't mean starting over.
- **Export data (CSV)** and the **30-day report (PDF)** are for spreadsheets, a coach or a doctor.
- **Delete all data** wipes the phone and starts profile setup again.

Nothing is sent to a server. The only network requests are Open Food Facts searches and barcode lookups.

## iOS & Android apps

The native apps reuse the same code and switch to native features when running on a phone:

| | iOS | Android |
|---|---|---|
| Camera / photo library | Native camera and Photos picker (`@capacitor/camera`) | Native camera and Android Photo Picker |
| Haptics | Taptic Engine | Vibration motor |
| Confirm dialogs | Native alert | Native dialog |
| Safe areas | Notch, Dynamic Island, home indicator | Edge-to-edge status and navigation bars |
| Back | Swipe sheets down | Hardware/gesture **Back** closes the top sheet, then returns to Today, then leaves the app |
| Data | Saved to localStorage and mirrored to UserDefaults so iOS can't evict it | Mirrored to SharedPreferences |
| Reminders & rest timer | Local notifications, also shown on a paired Apple Watch | Local notifications, also shown on a paired Wear OS watch |
| Watch buttons | Clock in / Clock out buttons on the notification | Same, on the notification and the watch |
| Barcode scanner | Live camera scanning in the app | Live camera scanning in the app |
| Export & share | Share sheet (Files, AirDrop, WhatsApp…) | Android share sheet |
| Status bar | Follows light/dark mode | Follows light/dark mode |

> **About the watch:** there is no separate watch app. The watch shows the phone's notifications with their buttons, so you can clock in from a gym reminder and clock out from the "clocked in" notification on your wrist while the app is running in the background on your phone. A standalone watchOS / Wear OS app would be a separate project.

### Build them

You need **Xcode** (on a Mac) for iOS, and **Android Studio** for Android.

```bash
npm install

npm run ios        # build web, sync, open Xcode → pick a device → Run
npm run android    # build web, sync, open Android Studio → Run
npm run android:apk  # or build a debug APK from the command line
```

After changing web code, run `npm run cap:sync` (or the commands above) to copy it into the native projects.

For live reload on a real phone: `npm run dev`, then `CAP_SERVER_URL=http://<your-computer-ip>:5173 npx cap run android` (or `ios`).

To publish, set your own bundle ID in `capacitor.config.ts` (`appId`, currently `com.caloriesdetector.app`). Then sign in Xcode with your Apple Developer account, or create a release keystore in Android Studio (*Build → Generate Signed App Bundle*). Icons and splash screens are generated from `assets/` with `npx @capacitor/assets generate`.

### CI

`.github/workflows/mobile.yml` builds the web app, runs the tests and user journeys, and builds an Android APK and an unsigned iPhone IPA on every push. Both can be downloaded from the workflow run's **Artifacts**. Pushing a `v*` tag also attaches them to a GitHub Release.

## Run it

```bash
npm install
npm run dev               # http://localhost:5173
```

Production: `npm run build` makes a static site in `dist/` that any static host can serve (`npm start` previews it). There is no server or API key: search, plans and tracking run entirely on the device, and your data is stored on the device.

```bash
npm test         # calculation + database integrity tests
npm run test:e2e # user journeys on emulated iPhone 14, iPhone SE and Pixel 7
npm run typecheck
```

## How the numbers work

- **Calorie target**: BMR (Mifflin-St Jeor) × activity factor, then −20 % to lose fat, +10 % to build muscle. There is a floor of 1,500 kcal for men and 1,200 kcal for women.
- **Protein**: 2.0 g/kg while cutting, otherwise 1.8 g/kg. Fat is 27–28 % of calories and carbs fill the rest.
- **Limits**: free sugar under 10 % of calories and saturated fat under 10 % (WHO). Sodium under 2,000 mg.
- **Pregnancy**: maintenance plus 340 kcal in the 2nd trimester, 452 kcal in the 3rd and 330 kcal while breastfeeding (Institute of Medicine), with no deficit.
- **Meal ideas**: what's left of the day's calories and protein is shared over the meals still ahead (breakfast 25 %, lunch 35 %, dinner 30 %, snack 10 %; snacks stay under 300 kcal). Dishes are scored on fit, protein, a nutrient-density score, your style and cuisines, and what you like, skip and log.
- **Walking**: about 0.5 kcal per kg of body weight per 1,000 steps.
- **Exercise calories**: MET × body weight (kg) × hours. Each completed strength set counts as 2 minutes, including rest. Clocked-in time with no exercise logged counts as general gym training (3.5 MET).

This is general guidance, not medical advice.

## Project layout

```
capacitor.config.ts      Native app config (bundle ID, system bars, splash)
ios/, android/           Native projects (generated by Capacitor, safe to edit)
assets/                  Icon and splash sources
src/lib/platform.ts      Native/web bridge: camera, haptics, dialogs, storage, back button
src/data/foods.ts        Food database
src/data/exercises.ts    Exercise & activity database
src/lib/nutrition.ts     Targets, health score, suitability, search
src/lib/fitness.ts       Session calories, plan generator
src/lib/diet.ts          Food recommendations & sample day
src/lib/ideas.ts         Daily meal ideas (scoring, sizing, learning from likes and logs)
src/lib/store.ts         localStorage-backed state
src/screens/*            Today, Food, Train, Plan, Profile (+ onboarding)
src/components/*         Sheet, segmented control, rings, food/meal sheets
```

## Credits

- Exercise photos and instructions: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (public domain).
- Sport and activity icons: [Material Symbols](https://fonts.google.com/icons) (Apache 2.0), [Tabler Icons](https://tabler.io/icons) (MIT), [Lucide](https://lucide.dev) (ISC) and [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors (CC BY 3.0), via [react-icons](https://react-icons.github.io/react-icons/).
- Gym movement pictograms were drawn for W, the app Forge grew from.
