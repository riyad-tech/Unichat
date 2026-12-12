# UniChat Design System Specification

> **Identity:** *Composed, editorial, exact.*  
> **Scope:** Unified visual language, semantic tokens, typography, spacing, components, navigation, and responsive architecture shared across **Student Web** (`apps/web`), **Teacher Dashboard**, **University Admin Panel**, and **Super Admin Panel** (`apps/admin`).

---

## 1. Visual Identity & Design Principles

UniChat is a multi-university academic communication and management platform. Its design language draws from the quiet craft of Linear, Notion's clean information hierarchy, Telegram's comfortable messaging ergonomics, Discord's community navigation, and Apple's restrained spacing and typography — synthesized into a distinct institutional identity without copying any single product.

### Core Principles
1. **Quiet Chrome, Authoritative Content:** Surfaces use subtle cool-slate archival tones (`#f7f8fa` light / `#0a0c10` dark) and 1px hairline dividers so academic schedules, deadlines, messages, and telemetry carry visual priority.
2. **One Confident Brand Accent:** Oxford indigo-blue (`#2557d6` light / `#5b8def` dark) is reserved for primary actions, active navigation indicators, and high-signal academic metadata (course codes, unread counts).
3. **Zero Visual Slop:** No gratuitous gradients, glowing shadows, uppercase tracked table headers, emoji chrome, heavy `font-extrabold` headings, or repetitive KPI card walls.
4. **Bilingual Parity (English & Bangla):** `Inter` paired with `Noto Sans Bengali` ensures Bangla headlines, body copy, and notice cards render cleanly with relaxed `1.68` line-height under `html[lang="bn"]`.
5. **Institutional Precision:** Course codes (`CSE414`), time slots (`09:00–10:30`), room numbers, timestamps, and counts use `JetBrains Mono` / `tabular-nums` (`.font-mono-meta`) for effortless scanning.

---

## 2. Color System & Semantic Tokens

Centralized in:
- `packages/design-tokens/src/theme.css`
- `apps/web/src/app/globals.css`
- `apps/admin/src/app/globals.css`

### 2.1 Brand & Neutrals

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--uc-brand` | `#2557d6` | `#5b8def` | Primary actions, active indicators, course codes |
| `--uc-brand-hover` | `#1d46b3` | `#74a0f5` | Primary hover states |
| `--uc-brand-soft` | `rgba(37, 87, 214, 0.08)` | `rgba(91, 141, 239, 0.14)` | Soft highlight chips, active backgrounds |
| `--uc-brand-border` | `rgba(37, 87, 214, 0.22)` | `rgba(91, 141, 239, 0.30)` | Accent borders, avatar rings |
| `--uc-bg` | `#f7f8fa` | `#0a0c10` | Application canvas |
| `--uc-surface` | `#ffffff` | `#11141b` | Cards, panels, modals, top bar |
| `--uc-surface-subtle` | `#f1f3f7` | `#171b24` | Secondary surfaces, hover tracks, table headers |
| `--uc-surface-elevated` | `#ffffff` | `#1b202b` | Popovers, dropdowns, command palette |
| `--uc-border` | `#e4e7ee` | `#222735` | Standard 1px hairlines |
| `--uc-border-strong` | `#cfd5e2` | `#2f3648` | Input borders, modal outlines, hover edges |
| `--uc-text` | `#0f172a` | `#eef1f7` | Primary text (deep navy-charcoal) |
| `--uc-text-secondary` | `#475569` | `#a4aec2` | Descriptions, metadata, secondary copy |
| `--uc-text-muted` | `#64748b` | `#727d93` | Timestamps, helper captions, placeholders |

### 2.2 Semantic Colors

| Semantic Role | Token | Light Mode | Dark Mode |
|---|---|---|---|
| Success / Live / Approved | `--uc-success` | `#15803d` | `#34d399` |
| Warning / Due Soon / Pending | `--uc-warning` | `#b45309` | `#fbbf24` |
| Danger / Overdue / Suspended | `--uc-danger` | `#dc2626` | `#f87171` |
| Info / Institutional | `--uc-info` | `#0369a1` | `#38bdf8` |

### 2.3 Dedicated Chat Workspace Tokens

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `--uc-chat-rail` | `#17222b` | `#0d131a` | Conversation sidebar rail (Student & Teacher chats) |
| `--uc-chat-rail-hover` | `rgba(255, 255, 255, 0.06)` | `rgba(255, 255, 255, 0.06)` | Sidebar conversation hover |
| `--uc-chat-rail-active` | `rgba(91, 141, 239, 0.18)` | `rgba(91, 141, 239, 0.20)` | Active conversation highlight |
| `--uc-chat-in` | `#ffffff` | `#181d27` | Incoming message bubble |
| `--uc-chat-out` | `#2557d6` | `#2a57c7` | Outgoing message bubble |
| `--uc-chat-out-text` | `#ffffff` | `#ffffff` | Outgoing message text |

---

## 3. Typography & Bangla Support

Fonts loaded via Google Fonts stylesheets in both root layouts (`apps/web/src/app/layout.tsx`, `apps/admin/src/app/layout.tsx`):
- **Sans (English + Bangla):** `'Inter', 'Noto Sans Bengali', -apple-system, BlinkMacSystemFont, sans-serif`
- **Monospace (Codes, Times, Rooms):** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`

### Type Scale

| Level | Size | Weight | Tracking | Line Height | Usage |
|---|---|---|---|---|---|
| Page Title (`PageHeader`) | `20px` (`text-[20px]`) | `600` (`font-semibold`) | `-0.015em` | `1.3` | Primary screen heading |
| Section Title (`SectionHeader`) | `14px` (`text-[14px]`) | `600` (`font-semibold`) | `-0.01em` | `1.35` | Major content sections |
| Card / Row Heading | `13.5px` | `600` / `500` | normal | `1.4` | Notice titles, course cards, table primaries |
| Body | `13px–14px` | `400` | normal | `1.55` | Descriptions, chat messages, body copy |
| Caption / Meta | `11px–12px` | `400–500` | normal | `1.4` | Timestamps, secondary metadata, subtitles |
| Mono Meta (`.font-mono-meta`) | `11px–12px` | `500` | normal | `1.3` | Course codes, room numbers, HH:MM slots, KPIs |

### Bangla Typography Rules
When `locale === 'bn'`, `html[lang="bn"]` enforces `line-height: 1.68` and `letter-spacing: 0` so Bengali conjuncts (`যুক্তাক্ষর`) and ascenders/descenders (`কার`, `ফলা`) never clip or collide across multi-line cards or tables.

---

## 4. Spacing, Radii, Borders & Elevation

- **Base Grid:** `4px` spacing unit (`p-3` / `p-4` / `p-5` / `gap-4` / `gap-6`).
- **Radius Scale (Nested Radii):**
  - `--uc-radius-sm`: `6px` (chips, inner tab items, keycaps)
  - `--uc-radius-md`: `8px` (buttons, inputs, nav rows)
  - `--uc-radius-lg`: `12px` (cards, hairline KPI rails, dropdowns)
  - `--uc-radius-xl`: `16px` (modals, chat workspace shells)
- **Shadow Scale (Restrained):**
  - `--uc-shadow-xs`: `0 1px 2px rgba(15, 23, 42, 0.04)` (subtle elevated controls)
  - `--uc-shadow-sm`: `0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)` (cards)
  - `--uc-shadow-md`: `0 12px 32px rgba(15, 23, 42, 0.12)` (modals, command palette, popovers)
- **Hairline KPI Rails:** Instead of floating disconnected metric cards, dashboards group 3–4 headline metrics inside a single hairline-divided rail (`gap-px bg-[var(--uc-border)] border rounded-[var(--uc-radius-lg)]`), reducing visual noise and improving comparative scanning.

---

## 5. Component Catalog

Shared primitives implemented in:
- `apps/web/src/components/ui/Primitives.tsx`
- `apps/admin/src/components/ui/Primitives.tsx`

| Component | Variants / Features |
|---|---|
| `Button` | `primary`, `secondary`, `ghost`, `danger`; sizes `sm`, `md`, `lg`; tactile `active:scale-[0.985]` press feedback; accessible `focus-visible` ring |
| `Card` | Hairline border (`1px solid var(--uc-border)`), `rounded-[var(--uc-radius-lg)]`, optional subtle shadow |
| `Badge` | `neutral`, `brand`, `success`, `warning`, `danger`, `info` with crisp translucent tinted surfaces and subtle inset borders |
| `Keycap` | Compact monospace keyboard hint (`⌘K`, `ESC`) |
| `Input` / `Select` / `Textarea` | Consistent `h-9` (`36px`) density, clean focus accent ring, dark-mode surface harmony |
| `PageHeader` | Unified top-of-page title (`20px semibold`), optional `meta` badge, muted subtitle, and right-aligned action slot |
| `SectionHeader` | Consistent `14px semibold` section heading with optional icon, count, and link/action slot |
| `Tabs` | Quiet hairline segmented bar (`bg-[var(--uc-surface-subtle)]`) with elevated white/surface active pill and optional item count |
| `PaginationBar` | Previous / Next navigation with `tabular-nums` page indicator |
| `Modal` / `ConfirmDialog` | Backdrop blur, keyboard Escape handling, configurable `maxWidth`, smooth `.uc-enter` transition, destructive confirmation pattern |
| `AvatarBadge` | Soft brand tinted circle with crisp inset ring and 2-letter initials |
| `EmptyState` / `ErrorBanner` / `SuccessBanner` / `LoadingSkeleton` / `LoadingRows` / `Toast` | Standard feedback states across every data-backed screen |
| `CountdownBadge` | Live client-side ticking deadline badge (`Upcoming`, `Due Soon`, `Urgent`, `Overdue`, `Completed`, `Cancelled`) with server clock skew adjustment |

---

## 6. Navigation Architecture

### Desktop Navigation (`>= 1024px`)
- **Collapsible Sidebar:** `248px` (`apps/web`) / `252px` (`apps/admin`) expanded, collapsing smoothly to `68px` icon rail with state persisted in `localStorage`.
- **Active State:** Soft brand tint fill plus a `2.5px` vertical left accent indicator.
- **Grouped Structure:**
  - *Student Web:* `Workspace` (Home, Chats, Groups) · `Academics` (Academic Notices, Routine, Planner) · `Account` (Profile & Settings).
  - *Teacher Console:* Overview, Messages, Teaching Routine, Notices, Assessments.
  - *University Admin:* Overview, Academics, Class Routines, Teachers & Students, Verifications, Academic Groups, Announcements & Reports.
  - *Super Admin:* Overview, Universities, Global Users, University Admins, Audit & Security Logs, Moderation Reports, System Settings.
- **Top Bar (`h-14`):** University tenant switcher (multi-university), `⌘K` Quick Jump Command Palette, language switcher (`EN` / `বাংলা`), light/dark theme toggle, notification popover with unread dot, and profile dropdown menu.

### Mobile & Tablet Navigation (`< 1024px`)
- **Student Web:** Clean **5-slot bottom tab bar** (`Home`, `Chats`, `Notices`, `Routine`, `More`) to prevent overcrowded bottom navigation; tapping `More` opens a touch-friendly slide-up sheet for `Groups`, `Planner`, `Profile`, and `Sign out`.
- **Admin & Faculty Console:** Slide-over drawer triggered from the compact mobile top bar, preserving full viewport width for tables and routine grids.

---

## 7. Micro-Interactions & Motion

- **Curve:** `--uc-ease-out: cubic-bezier(0.22, 1, 0.36, 1)`
- **Page / Modal Entrance (`.uc-enter`):** `180ms` subtle opacity + `4px` upward translate — fast, restrained, never sluggish.
- **Tactile Press Feedback:** Primary and secondary buttons depress subtly (`active:scale-[0.985]`).
- **Keyboard Ergonomics:** Global `⌘K` / `Ctrl+K` command search palette, `Escape` closes modals and menus, `Enter` sends chat messages (`Shift+Enter` inserts newline).
- **Optimistic Chat Feedback:** Reactions and read markers update optimistically with rollback on API error.

---

## 8. Responsive Breakpoint Strategy

All screens are engineered against the 6 target viewports:
- **1440px Desktop** & **1280px Laptop:** Full collapsible sidebar, 12-column asymmetric dashboards (8/4 split), 3-pane desktop chat layout (Conversations rail · Active thread · Profile/details panel).
- **1024px Tablet Landscape:** Collapsible sidebar defaults cleanly; multi-column grids collapse gracefully.
- **768px Tablet Portrait:** Single-column stacked workspace, responsive horizontal scroll containers (`overflow-x-auto`) on data tables, drawer/bottom-bar navigation.
- **390px & 360px Mobile:** Global `overflow-x: hidden` guard, 5-slot bottom tab bar (`apps/web`), full-screen single-pane chat view with back arrow, wrapped `PageHeader` action controls, and stacked list/card fallbacks.
