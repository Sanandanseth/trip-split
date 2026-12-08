# TripSplit
Collaborative group trip planner with multi-stop routes and expense settlement.

**Live:** _add URL_ | **Screenshots:** _add 3 or 4 here_

## Features
Trips with join link/code, admin and member roles, join/exit times, reorderable stops with six travel modes, equal and exact splits, upfront bookings, live balances, charts, minimised settlement.

**Extras:** one-tap demo trip, per-leg Google Maps directions, mark settlements paid, CSV export, local mode without a backend.

## Stack
HTML, CSS, vanilla JS, Supabase (Postgres). Library: supabase-js. Built with AI assistance.

## Setup
1. Run `schema.sql` in the Supabase SQL editor.
2. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` (see `.env.example`).
3. Vercel: framework "Other", build command `node build.js`, output directory `.`.
4. Local: `node test.js`, then `npx serve .` (without keys it runs in local mode).

## Late joiner logic
Joining before the start date bills you from the start; joining later bills you from that moment. A person shares an expense only if its date is inside their window, unless an admin explicitly includes them. This is re-checked on every calculation, so correcting a join or exit time updates old expenses. In exact splits, a removed person's amount is divided equally among the rest.

## Settlement logic
Money is stored as integers. Spare paise are handed out one each. Balances are split into the largest number of zero-sum groups (exact up to 16 people, greedy above), giving the fewest transfers.

## Concurrency
Each save checks a version number. On conflict the change is re-applied to the latest data. Two edits to the same item: the later one wins.

## Limitations
No passwords: anyone with the link can join, and roles are enforced in the app, not the database. Each person has one join/exit window.

## Problem
Group trip plans and costs are scattered, and settling up by hand is slow.

## Data model
One `trips` table: `code`, `data` (JSON: members, stops, expenses, payments), `version`. Access is through three database functions.

## Demo, search and help
Each browser gets one resettable demo trip. Expenses can be searched and filtered. A Help page is built in.
