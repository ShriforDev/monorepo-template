# Tech Stack

> **Status:** Adopted

## Decision

| Part | Stack |
|---|---|
| Web | TypeScript + React (DOM) + Vite |
| Mobile | TypeScript + React Native + Expo |
| Shared | TypeScript packages, written once and used by both apps |
| Tooling | Bun manages installs and scripts for all of the above |

## How the pieces relate

Each tool sits at a different layer. They are not alternatives to one another.

| Layer | Tool | Role |
|---|---|---|
| Language | **TypeScript** | JavaScript with types. All frontend code is written in it. |
| UI library | **React** | Builds UI from components. Describes *what* to show. |
| Renderer (web) | **React DOM** | Draws HTML (`<div>`, `<button>`) in the browser. |
| Renderer (mobile) | **React Native** | Draws real native UI (`<View>`, `<Text>`) on iOS and Android. |
| Web build tool | **Vite** | Dev server and production bundler for the web app. |
| Mobile toolkit | **Expo** | Dev server, native APIs (camera, push), routing, and store builds via EAS. |
| Package manager | **Bun** | Installs packages and runs scripts. A tool, not a language. |

Web and mobile share the language and the React model. Only the UI building blocks differ.

## Why two apps, not one

- Web and mobile usually need different screens. Web has dashboards and dense tables; mobile has quick actions, camera and push.
- Expo can export to web (react-native-web), but it is weaker for dashboards, SEO and shadcn-style UI.
- So screens stay separate, and everything beneath them is shared: API client, types, validation, translations and business logic.

**Exception:** if the web app is just the mobile app in a browser, with the same screens, a single Expo app for all three platforms is acceptable.

## Rejected alternatives

| Option | Why not |
|---|---|
| Native Swift + Kotlin | Two extra languages and every screen built three times. Only for heavy native work (AR, advanced background tasks); Expo native modules cover most of those cases. |
| Flutter | Strong on mobile, but Dart cannot share code with a React web app. |
