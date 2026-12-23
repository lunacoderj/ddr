# `apps/mobile` — Android Mobile Application (Stub)

Planned stack: **React Native + Expo + Expo Router + TypeScript**  
Scheduled build phase: **Phase 3** (scaffolded with `npx --yes @expo/agent-cli@latest new` per `expo-overview` / `expo-project-structure` skills).

Critical Phase 0 notes for this workstation:
- Use **physical Android device** (Expo Go / EAS dev client) or remote `eas-simulator` (`7.7 GB` RAM host).
- Use **EAS Build free tier** for APK/AAB cloud builds (`jdk-25` installed locally; local Gradle typically requires JDK 17).
- Configure `metro.config.js` carefully for pnpm monorepo resolution on Windows.

First screen requirement:
- **Explore as Public** (no login required)
- **Login to Your Account** (authenticated access)
