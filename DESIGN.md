# Design System: Card Credit — A personal payment desk

## 1. Visual Theme & Atmosphere

A quiet, precise payment desk. The interface is built for a person checking what to
pay next, rather than a finance analyst. Density 5/10, variance 5/10, motion 3/10.
Use confident typography, generous negative space, ruled lists and an asymmetric
balance/next-payment composition. Avoid decorative photography and image-filled
headlines in this financial dashboard: the financial amount is the focal point.
Every visual has a job. A small calendar mark is the only illustration in the summary.

The screen must answer, in order: **How much remains this month? What is due next?
What action do I need to take?** All UI copy is concise Vietnamese.

## 2. Color Palette & Roles

- **Desk Canvas** `#F7F7F8` — page background, an absolute zinc neutral.
- **Paper Surface** `#FFFFFF` — data panels and forms.
- **Graphite Ink** `#242429` — primary text and the navigation surface; never pure black.
- **Secondary Ink** `#606069` — secondary copy, still readable on white.
- **Quiet Ink** `#75757E` — limited use for metadata, never required input labels.
- **Rule** `#E4E4E8` — thin separators, quiet grid structure.
- **Copper** `#AF573B` — the single chromatic accent, primary actions and focus indicators.
- **Copper Wash** `#FAEEE8` — attention and upcoming-payment backgrounds.

Use the same zinc family everywhere. No alternating green/blue/warm gray palettes.
Semantic statuses use the single copper accent or neutral ink, always with text/icons.
Never use only color to distinguish overdue, paid and pending states.
No neon colors, purple button glows, gradients or pure-black surfaces.

## 3. Typography Rules

- **Display and body:** self-hosted `Geist Variable`, with Vietnamese glyphs.
- **Figures and dates:** self-hosted `Geist Mono Variable`, tabular numerals.
- Page headings: `clamp(1.75rem, 3vw, 2.5rem)`, weight 550, tracking `-0.045em`.
- Main financial amount: `clamp(2.3rem, 4.8vw, 4rem)`, weight 450, tracking `-0.065em`.
- Body and helpers: minimum 14px, line-height 1.6; readable line lengths near 65ch.
- Structural uppercase labels may be 11–12px with extra tracking. Not for instructions.
- No Inter, generic serif, giant marketing headings or decorative typography.

## 4. Component Stylings

**Navigation:** charcoal horizontal masthead on desktop, three clear destinations.
Brand on the left, navigation central, owner/session on the right. On small screens,
keep the brand in a compact masthead and move the three destinations to a bottom bar.
All controls have at least 44px touch targets and clearly visible keyboard focus.

**Summary:** asymmetric layout, approximately 1.7:1. The main amount is printed on
white with paid/total figures below a thin progress rule. The next-payment panel has
a copper wash, a clearly printed due date and one secondary action. One primary CTA
per page: import on overview/inbox, save within a form.

**Lists:** show outstanding statements first. Use ruled rows rather than a row of
three equal metric cards. Bank identity, date, remaining amount and status each have
their own column; the action is never confused with transferring money.
On phones, each statement becomes a single-column block with labeled values.

**Forms:** persistent labels above inputs, real helper copy, explicit errors. Input
height at least 44px. Forms retain entered data when the network fails.
For imported statements, place the editable fields beside source text on desktop;
collapse source text below the fields on phones. Require explicit source verification.
Use a restrained step indicator: source → check → payment schedule.

**Buttons:** 8px radius, copper primary fill, white outline secondary, graphite text.
Give tactile `translateY(1px)` feedback when pressed. No outer glows or custom cursor.

**Loading:** layout-shaped skeleton, not a generic circular spinner. Long operations
use a subtle opacity pulse alongside descriptive text. Never invent sync progress.

**Empty states:** explain the next concrete action. No statements: add a card or import
a statement. All paid: acknowledge completion and link to payment history. Source
unreadable: show what is missing and leave manual entry available.

## 5. Layout Principles

Use CSS Grid for composition. Maximum content width 1280px, desktop gutters 40–56px,
mobile gutters 20px. Main vertical rhythm 24/32/48px. Panel radius 12px, modal 16px;
shadows only for overlays, where elevation conveys a real hierarchy.

Below 768px, all multi-column content collapses to a single column. No horizontal
scroll, no text overlapping icons, no absolutely stacked content. Use `min-height:
100dvh` for full-height shells. Headings scale with clamp. Long bank names and source
filenames must wrap without displacing controls. Phone navigation respects safe areas.

## 6. Motion & Interaction

Use CSS transform/opacity only, with a spring-like ease `cubic-bezier(.22,1,.36,1)`.
Spring reference: stiffness 100, damping 20. Hover/press transitions 160ms, page/list
entry 280–400ms, rows stagger by 35ms up to 210ms. Render progress with `scaleX`, never
animate width. The active navigation marker and pending processing state may breathe
through a slow opacity loop. Keep financial numbers still and immediately readable.

Honor prefers-reduced-motion: disable all loops and entry motion. No typewriter
effects, floating financial amounts, perpetual shimmer on already loaded content or
cinematic page transitions. These would compete with the user's task.

## 7. Anti-Patterns (Banned)

- No emojis, serif dashboard typography, Inter, neon or gradient headlines.
- No generic three-equal-card metric row, irrelevant charts or decorative stock photos.
- No fake banking logos, invented success statistics or round-number testimonials.
- No marketing filler, "scroll to explore", bouncing arrows or oversized empty heroes.
- No status that says connected/sent unless the current data supports it.
- No hidden labels, color-only statuses, sub-44px controls or low-contrast helper copy.
- No confirmation that claims a bank transfer occurred: this app records a payment.

## 8. Feature Architecture & Screen Briefs for Stitch

**Overview:** contextual title, outstanding balance for selected due month, paid/total,
nearest outstanding due date across periods, pending-source callout, month picker and
outstanding-first list, then reminder status. Keep total remaining across all periods
above the monthly summary with direct buttons for other due months, so the owner
understands why monthly and total balances differ. Include a collapsible three-step
guide: check the due date, pay in the bank app, record the paid amount here.
Default filter: not fully paid. Overdue items from other
months remain visible in a clearly separate attention section.

**Statement inbox:** explain source → check → schedule. Show pending count, source,
extracted amount, due date and whether information is incomplete. One clear review
button. Processed history remains a secondary tab. File import supports .eml/.pdf/.txt
and pasted text; preserve password/privacy and confirmation semantics.

**Review:** editable card, statement date, due date, total and optional minimum;
source beside these fields, warning when extraction is incomplete, required checkbox
confirming the source was checked. Do not display a fabricated confidence percentage.

**Cards & reminders:** manageable card list, reminder recipient and toggle, a visual
7/3/1/0-day schedule and overdue policy, truthful connection/delivery status. Show
user-facing names rather than centering protocols or server implementation details.

**Payment dialog:** bank identity, amount remaining, amount/date paid, optional note,
history and deliberate undo. "Record paid amount" is distinct from sending money.

Apply this document to Stitch prompts and to local implementation. This session uses
the skill's design-system workflow and local code; no external Stitch generation is
claimed or required for this implementation.

## 9. Statement review and correction

The earliest day includes every unpaid statement due that day. Keep the total
across months above the selected month and links to other months below the
summary so the selected balance and next date are visible on phones.
From any payment row show the statement date, original amount, recorded total,
remainder, issuer minimum when supplied and the available source. Preview the
new remainder before recording or reversing a payment. Keep voided rows visible.

This supersedes the statement-related design in [proposal #10](https://github.com/devsecopslonghn/card-credit-fe/pull/10).
Its cash ledger, purchases, receivables, rewards and historical Mongo reconciliation
fall outside the statement-first [v2 scope](https://github.com/devsecopslonghn/card-credit-be/blob/5a2b7432ad852ae1da7990517396c58066067531/docs/REBUILD.md).
