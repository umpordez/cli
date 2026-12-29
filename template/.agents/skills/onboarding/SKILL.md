---
name: onboarding
description: Designs what a person meets the first time they open the mobile app, from the first screen to the first thing done. Use when creating, changing or reviewing an onboarding, a welcome screen, a first-run question, a tutorial, or the moment to ask for a login, a permission or a payment.
---

# Design the first run

Nobody installs an app to finish its onboarding. It is good when it
takes the person, fast, to what they came for. The rules of a screen are
in [mobile-screen](../mobile-screen/SKILL.md). Paths below are inside
`mobile/{{PROJECT_SLUG}}/`.

## 1. Name the first success

Before any screen, write one sentence: "the person has ___". It is
something they made or got, such as a first workout planned or a first
expense saved. "Saw the features" and "created an account" are not. If
the README and the code do not tell it, ask the owner.

Then list every tap from opening the app to that sentence, and delete
each one it can live without. When none is left, open the app straight
on the first success, with no onboarding.

## 2. Weigh each screen

The number of screens is not the measure: five taps that build something
weigh less than one form. A screen stays when you can say what the
person gives and what they get back on it.

- **A question** changes something they see: the plan, the first list,
  the order of the home. Name the screen that reads the answer. With
  none, delete the question.
- **A lesson** is done, not read. Instead of a card that explains a
  gesture, give them a real or an example item to use it on.
- **A promotion** of the features or of premium goes away.
- One decision per screen, a default where there is one, and a way to
  skip. Whoever skips gets an app that works.

## 3. End with something done

The last step makes the first success with the answers and leaves it
saved. The next time they open the app, they continue it. Do not end on
"all set" over an empty home. Whoever skipped finds an
`EmptyState` whose button starts that same first action.

## 4. Ask when the reason is on the screen

| Ask for | When |
|---|---|
| An account | There is something to keep: "save your plan", after the plan <!-- if fullApp --> |
| Notifications | They just set a goal or a reminder, by `requestPermission()` in `src/services/notifications/` <!-- if fullApp --> |
| Any other permission | They tapped what needs it, never at launch |
| Payment | They saw what it unlocks, made with their own data <!-- if fullApp --> |
| A store rating | Never here: `noteHappyMoment()` decides |

A permission refused leaves the app working, with a way to turn it on
later.

<!-- if fullApp -->

## Where it is in the code

`src/pages/onboarding/` has `Welcome`, `Onboarding` (one question) and
`FirstAction`, in the `OnboardingStack` of `src/routes/index.tsx`. The
flow is right, and the item is only an example: put the first success of
this app in its place.

- The answer goes to `FirstAction` as the param `start`, and becomes the
  suggestion already written in the form: `onboarding.starts` in the
  texts of every language. The ids are the type `Start`, in
  `src/routes/types.ts`.
- `FirstAction` and the Action tab use the same
  `src/components/ItemForm.tsx`, so the first time teaches the real
  thing.
- Whoever skips goes straight to `src/pages/main/Home.tsx`, whose empty
  state opens that form.
- `completeOnboarding()` only marks that it is done. An answer needed
  later is saved by the service of whoever reads it.

<!-- end -->
<!-- if localApp -->

## Where it is in the code

This app has no onboarding: it opens on `src/pages/Home.tsx`. Start with
its empty state, which is often enough. When a first step is needed, it
is a screen in `src/routes/index.tsx`, and what says that it was done
goes in `src/services/prefs.ts`.

<!-- end -->

## Check it

1. Delete the app from the device, install it and count the taps and the
   seconds to the first success. Do it again skipping everything, and
   again refusing each permission.
2. Tell the owner to hand it to a few people without explaining, and to
   write down where they stop. With few users this teaches more than an
   A/B test.
3. Judge a flow by who reached the first success and came back, not by
   who finished the screens. The app measures nothing today: propose
   events only when asked, since they change the privacy answers of the
   stores.
