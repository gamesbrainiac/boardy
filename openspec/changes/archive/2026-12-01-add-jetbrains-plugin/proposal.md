# Proposal

## Why

Many agent-driven teams work in JetBrains IDEs (IntelliJ IDEA, PyCharm, WebStorm, GoLand, Rider). Without native support they would see a `.board.md` file only as raw markdown and lose the live view of which agent is working on which task. This change hosts the same renderer used everywhere else inside the IDE, so the board view is identical across hosts.

## What Changes

- New `packages/jetbrains` plugin (Kotlin, IntelliJ Platform Gradle Plugin 2.x), targeting IntelliJ Platform 2024.2 and later on every IDE.
- A split editor for `*.board.md`: a text editor plus a JCEF board preview, with an editor/split/preview layout toggle.
- The preview loads the renderer IIFE bundle from plugin resources and updates live on document changes, including unsaved edits and on-disk writes by agents.
- Clicking a task in the preview reveals its line in the text editor.
- The preview follows the IDE theme (light/dark and custom look-and-feels).
- Graceful fallback when JCEF is unavailable.
- A security posture with no network access and a minimal JS bridge.
- A file type and icon for `.board.md`.

## Capabilities

### New Capabilities

- `jetbrains-plugin`: Viewing `.board.md` files as live, read-only boards inside JetBrains IDEs.

### Modified Capabilities

None.

## Impact

- New Gradle build under `packages/jetbrains` with a committed Gradle wrapper. It uses JDK 21 through Gradle toolchains (auto-provisioned by foojay, since contributors may have only JDK 17).
- Depends on the renderer's IIFE bundle (`add-renderer`), which is copied into plugin resources at build time.
- `pnpm verify` and CI gain the plugin build, tests, and Plugin Verifier.

## Out of scope

- Inspections or annotations showing `@boardy/core` diagnostics in the text editor (core is JS; this needs a later change).
- Editing the board from the preview. The renderer is read-only.
- Publishing to the JetBrains Marketplace.
- IDE versions before 2024.2.
