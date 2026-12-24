import type { Tab } from "../App";

// The one-minute tour behind the ? button. Titles and text are English keys for t().
//
// A step points at a feature with `targets` (the first one on screen wins):
//   "name"          an element with data-tour="name"
//   "css:<sel>"     the first element matching a CSS selector
//   "header:<text>" a section header with that (translated) text
//   "tile:<text>"   a tile with that title;  "row:<text>" a row with that title
// A step with no target shows its card in the middle; `optional` skips it when nothing matches.

export interface Step {
  tab: Tab;
  targets?: string[];
  optional?: boolean;
  /** Only for people who can track a cycle (women). */
  women?: boolean;
  title: string;
  body: string;
}

export interface Guide {
  id: "quick";
  title: string;
  sub: string;
  steps: Step[];
}

export const QUICK_STEPS: Step[] = [
  {
    tab: "today",
    title: "Welcome to Forge 👋",
    body: "This short guide shows you how to count calories, track workouts and follow your plan. It takes about a minute.",
  },
  {
    tab: "today",
    targets: ["summary"],
    title: "Your day at a glance",
    body: "The big ring shows the calories you have left: eating fills it, workouts give calories back. The small ring counts your steps, and protein, carbs and fat sit below.",
  },
  {
    tab: "today",
    targets: ["water-cup"],
    title: "Drink water",
    body: "Tap the cup each time you drink. The water drains as the cup is counted, then the cup fills back up. Hold it to take a cup back.",
  },
  {
    tab: "today",
    targets: ["barcode"],
    title: "Scan a barcode",
    body: "Point the camera at the barcode on packaged food to get its calories and nutrition. You can also type the number.",
  },
  {
    tab: "today",
    targets: ["body-check"],
    title: "Body check & BMI",
    body: "Enter your height and weight to see your BMI and get a recommendation on how to train and what to eat. One tap applies it to your plan.",
  },
  {
    tab: "food",
    targets: ["food-search"],
    title: "Search any food",
    body: "Type a food like 'nasi lemak' or 'Milo'. Pick the portion and you'll see the calories, a health grade and whether it suits your goal.",
  },
  {
    tab: "food",
    targets: ["food-tools"],
    title: "Build your own meals",
    body: "Build a meal from any foods and amounts and save it to log in one tap later. Add your own foods from a nutrition label with 'New food'.",
  },
  {
    tab: "train",
    targets: ["clock-in", "clock-out"],
    title: "Start a workout at the gym",
    body: "Tap Start workout when you begin. A live timer counts your time and calories. Log sets and weights, then tap Finish to save the workout.",
  },
  {
    tab: "train",
    targets: ["log-activity"],
    optional: true,
    title: "Log other activities",
    body: "Played futsal or went for a run? Log it here with its duration and the calories are added to your day. There are 6,000+ exercises and sports, and you can create your own.",
  },
  {
    tab: "plan",
    targets: ["split"],
    title: "Your training plan",
    body: "Choose a split and your days per week. Press and hold a day or an exercise to drag it into your own order, and tap an exercise to see how it's done.",
  },
  {
    tab: "plan",
    targets: ["plan-tabs"],
    title: "What to eat",
    body: "The Nutrition tab shows your calorie and protein targets, foods to eat and limit, and a sample day of meals you can log.",
  },
  {
    tab: "profile",
    targets: ["field-weight"],
    title: "Keep your profile up to date",
    body: "Update your weight here as it changes, along with your goal and activity below. Every target and plan in the app adjusts automatically.",
  },
  {
    tab: "today",
    targets: ["help"],
    title: "Need help again?",
    body: "Tap the ? button any time to see this tour again.",
  },
];

export const GUIDES: Guide[] = [{ id: "quick", title: "Quick tour", sub: "The main things, in about a minute", steps: QUICK_STEPS }];
