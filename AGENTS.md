# AGENTS.md

## Project

Jalebi Point is a mobile-first shop management app for a Pakistani sweet shop.

Stack: Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui.

## Non-negotiable rules

- **Mobile-first design:** Build for the phone screen first, then enhance the layout for tablet and laptop.
- **Large touch-friendly buttons:** Interactive controls must be easy to tap. Use a minimum target size of 44×44px.
- **Simple clean code:** Keep components small and readable. Prefer straightforward solutions over unnecessary abstraction.
- **Use Supabase for all data:** All persistent data and data access must go through Supabase. Do not add another database or backend data layer.
- **Pakistani Rupees only:** Every monetary amount must be shown in Pakistani Rupees using the `Rs` format, for example `Rs 250`.
- **Asia/Karachi timezone:** Use `Asia/Karachi` for all dates, times, and reporting.
- **Stay on task:** Always keep changes limited to the current task. Do not refactor, restyle, or modify unrelated files unless the task requires it.

## Current phase

- App shell, top bar, bottom navigation, and five pages are in place.
- Supabase email/password auth is connected with a manual owner account. All app pages are protected; there is no public signup.
- The database schema migration and TypeScript types are in place.
- The Products page is live with Supabase CRUD, active/inactive toggles, delete confirmation, success messages, and live updates. Token, order, revenue, and settings screens are still placeholders.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
