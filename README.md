# Aidra

An AI executive assistant for your phone and desktop. You tell Aidra what your day needs, by voice or text. It runs your calendar, inbox, calls, messages, reminders, money and travel the way a top human executive assistant would, and asks before anything important.

**Status:** Phase 0 (foundations) in progress. The web and phone apps run with sample data; Aidra's AI brain connects once the Anthropic API is funded.

## Where things are

| What | Where |
| --- | --- |
| Live web app | https://aidra-one.vercel.app |
| Full product plan (live, editable) | [Virtual executive assistant app: product plan](https://claude.ai/artifact/BAFgfCzG9YfKgZAsNHwZZV) |
| Design canvas (live screens) | [Aidra app design](https://claude.ai/artifact/AeeBcT2CqRabGe9z77yChn) |
| Plan summary | [docs/PLAN.md](docs/PLAN.md) |
| Build checklist | [docs/CHECKLIST.md](docs/CHECKLIST.md) |
| Design direction and tokens | [design/README.md](design/README.md) |
| Screen source files | [design/](design/) |
| Guide for Claude sessions | [CLAUDE.md](CLAUDE.md) |

## Run it

```bash
pnpm install
pnpm dev:web      # desktop web app on http://localhost:3000
pnpm dev:mobile   # phone app; scan the QR code with the free Expo Go app
pnpm check        # type checks, tests and build
```

## Platforms

- Web app for desktop and laptop (Next.js, hosted on Vercel).
- Native iPhone and Android apps (Expo / React Native).
- One account synced across all devices.

## Markets

US and UK first, then the rest of the English-speaking world, then Europe and Asia, then Africa including Nigeria.
