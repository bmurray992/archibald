# Archie Brand

The kept fire of return.

This is the canonical reference for Archie's visual identity. For a rendered, browsable version with live specimens, open `brand-kit.html`.

---

## 1. Identity

Archie is a personal intelligence vault — clean and minimal like a Moleskine, warmer than Notion, more deliberate than search. The mark is **a brazier holding Percy's flame**: a fire bowl that preserves the spark Percy generates. Percy is the active spark; Archie is the keeper.

- **Personality** — Authoritative. Quiet. Considered. A vault that respects the materials it holds.
- **Voice** — Warm but precise. Like a librarian who knows their stacks. No marketing voice.
- **Posture** — Paper-white default. Generous space. Purple authority, orange spark of activity.

The aesthetic name is **Modern Archivist**.

---

## 2. The Mark

The Archie mark is a **brazier holding Percy's flame**: a fire bowl with Percy's exact two-flame composition burning inside. The flame is widened to fit the bowl and slid into the rim so the curl reads at the lip while the body rises above. Lanterns carry fire through the dark; braziers are where it stays — the focal point you return to.

**Family unity by shared flame.** Archie literally uses Percy's flame paths — both the upper main flame and the lower curl. The composition is stretched 1.5× horizontally to fill the wider brazier bowl, and slid down so the widest part of the flame sits at the bowl rim. The flame's lower portions are clipped at the rim curve where the bowl visually contains them. Same gradient (orange #E5512C → #F5793B → #F9A825). Percy is the spark; Archie is the keeper.

### Variants

| File | Use |
|---|---|
| `assets/logos/archie-color.svg` | **Primary.** Purple hearth + gradient flame on light backgrounds. |
| `assets/logos/archie-color-light.svg` | White hearth + gradient flame for dark backgrounds (purple, navy, dark). |
| `assets/logos/archie-purple.svg` | Mono purple — monochrome contexts on light backgrounds. |
| `assets/logos/archie-white.svg` | Mono white — for use on the brand purple or any dark. |
| `assets/logos/archie-dark.svg` | Mono `#1C1C1E` — print or single-color black. |
| `assets/logos/archie-orange.svg` | Mono orange — rarely used; secondary monochrome. |

### Geometry

- **Source viewBox**: `0 0 1024 1024`
- **Bowl shape**: Filled purple bowl, 660 units wide, with a dipped rim (rim curve from y=700 at corners down to y=750 at center)
- **Bowl depth**: ~220 units from rim to bottom
- **Flame**: Percy's exact upper-flame and lower-curl paths, scaled 1.5× horizontally and 1.114× vertically, transform `translate(255.46 210.67) scale(1.6712 1.1141) translate(-396 -359)`
- **Clipping**: Flame is clipped at the bowl's rim curve via `clipPath` so the bowl crisply contains the lower portions of the flame

### Lockups

| File | Use |
|---|---|
| `assets/logos/lockup-horizontal-color-light.svg` | **Default lockup, light backgrounds.** |
| `assets/logos/lockup-horizontal-color-dark.svg` | Default lockup, dark backgrounds (white stroke + gradient flame). |
| `assets/logos/lockup-horizontal-purple.svg` | All-purple mono horizontal. |
| `assets/logos/lockup-horizontal-white.svg` | All-white mono horizontal. |
| `assets/logos/lockup-horizontal-dark.svg` | All-dark mono horizontal. |
| `assets/logos/lockup-vertical-color-light.svg` | Vertical lockup for square contexts (avatars, splash). |
| `assets/logos/lockup-vertical-color-dark.svg` | Vertical lockup, dark backgrounds. |
| `assets/logos/lockup-vertical-purple.svg` | Mono purple vertical. |
| `assets/logos/lockup-vertical-white.svg` | Mono white vertical. |
| `assets/logos/lockup-vertical-dark.svg` | Mono dark vertical. |

Horizontal lockup: mark height 200, wordmark cap height 130, hearthstone-aligned to wordmark baseline.
Vertical lockup: mark height 280, gap 36, wordmark cap height 80, centered.

---

## 3. Color

### Brand tokens

| Token | Hex | Role |
|---|---|---|
| `--archie-bg` | `#F8F9FB` | Paper white — page background |
| `--archie-surface` | `#F1EFF8` | Lavender-tinted — cards |
| `--archie-soft` | `#EDEBF5` | Tag clouds, subtle fills |
| `--archie-purple` | `#5B3E9D` | Primary accent — sidebar, brand mark, links |
| `--archie-orange` | `#F5793B` | Secondary accent — focus, hover, the spark |
| `--archie-dark` | `#1C1C1E` | Body text, primary buttons |
| `--archie-gray` | `#D2D3D9` | Default borders |
| `--success-glow` | `#10B981` | Success states |
| `--error-glow` | `#EF4444` | Error states |

### Purple gradient

Used for the logo's optional gradient backdrop and any hero-scale brand surfaces.

```
linear-gradient(135deg, #8B5CF6 0%, #5B3E9D 50%, #4C1D95 100%)
```

### Flame gradient (shared with Percy)

```
linear-gradient(0% #E5512C, 55% #F5793B, 100% #F9A825) at angle (0,0) → (0.6,1)
```

This is the *family connection* to Percy. The orange spark is shared across both products.

### Color philosophy

Two colors carry the entire emotional weight: **Purple** = authority, depth, considered judgment (the resting state). **Orange** = energy, focus, the active spark (sparingly applied). Everything else is grayscale or near-grayscale.

### Dark variant

Light is the default. Dark is a sanctioned alternate surface for users who prefer it (and for ambient contexts like night, dim rooms, or long reading sessions). The brand mark, the sidebar purple, and the orange spark are unchanged across modes — only the page surfaces, text, and borders shift. Treat dark as "the same archive in a dim reading room," not a different brand.

| Token | Hex / value | Role |
|---|---|---|
| `--archie-bg-dark` | `#0B0E16` | Page background — deep slate, not pure black |
| `--archie-surface-dark` | `#161B26` | Cards |
| `--archie-surface-dark-elevated` | `#1F2533` | Hovered / raised card |
| `--archie-soft-dark` | `rgba(91, 62, 157, 0.12)` | Tag clouds, subtle purple-tinted fills (mirrors `--archie-soft`) |
| `--archie-border-dark` | `rgba(255, 255, 255, 0.08)` | Default border |
| `--archie-border-dark-subtle` | `rgba(255, 255, 255, 0.04)` | Hairline dividers |
| `--archie-text-dark` | `rgba(255, 255, 255, 0.92)` | Body text |
| `--archie-text-dark-secondary` | `rgba(255, 255, 255, 0.65)` | Secondary text, captions |
| `--archie-text-dark-muted` | `rgba(255, 255, 255, 0.40)` | Tertiary, placeholder |

**Unchanged across modes:** `--archie-purple` (sidebar in both), `--archie-orange` (accent in both), flame gradient, success/error semantic colors.

**Sidebar in dark mode:** stays `--archie-purple`. The brand spine is constant — purple holds against both paper-white and deep-slate page surfaces.

**Card hover in dark mode:** same rule as light — border shifts to `--archie-orange`, surface lifts to `--archie-surface-dark-elevated`, `translateY(-2px)`.

**Glow in dark mode:** orange glow is more visible against dark; reduce intensity to `0 0 10px rgba(245, 121, 59, 0.18)` (vs. light's `0 0 12px rgba(245, 121, 59, 0.2)`) to avoid over-glow.

**Default mode and toggle:** Light is the first-load default. The toggle lives in two places: a small icon in the app header (cycles light → dark → system) and a 3-way segmented control in Settings → Appearance. Persisted in localStorage as `archie-theme` with values `"light" | "dark" | "system"`. The application root carries `.dark` or `.light` on `<html>`; CSS variables are scoped under `:root` (light) and `.dark` (dark override).

**Login surface respects the persisted theme.** If a user has never logged in (no localStorage), light is shown.

---

## 4. Typography

Three faces. Strict hierarchy.

| Use | Family | Weight | Notes |
|---|---|---|---|
| Display, headings | Space Grotesk | 600 (SemiBold) | UPPERCASE with `letter-spacing: 0.05em` |
| Subheadings | Space Grotesk | 500 (Medium) | Mixed case, no extra tracking |
| Body | Plus Jakarta Sans | 400 (Regular), 500 (Medium) | `line-height: 1.6` for paragraphs |
| Code, paths, tokens | JetBrains Mono | 400, 500 | Tabular when used for numerals |

### Type scale

| Style | Family | Weight | Size | Tracking | Case |
|---|---|---|---|---|---|
| Display | Space Grotesk | 600 | 56px | 0.05em | UPPERCASE |
| Heading 1 | Space Grotesk | 600 | 32px | 0.04em | UPPERCASE |
| Heading 2 | Space Grotesk | 500 | 24px | 0 | Mixed |
| Body | Plus Jakarta Sans | 400 | 16px | 0 | Mixed |
| Caption | Plus Jakarta Sans | 500 | 13px | 0 | Mixed |
| Mono | JetBrains Mono | 400 | 13px | 0 | — |

The wordmark "ARCHIE" is set in Space Grotesk SemiBold (600), all-caps, with `letter-spacing: 0.05em`. The provided wordmark SVGs are already outlined — do not retypeset.

---

## 5. Components

### Sidebar — 300px wide

```css
background: var(--archie-purple);  /* #5B3E9D */
color: rgba(255, 255, 255, 0.9);
width: 300px;
```

Active nav item:
```css
border-left: 4px solid var(--archie-orange);
background: rgba(255, 255, 255, 0.15);
```

Hover (non-active): `box-shadow: inset 4px 0 0 var(--archie-orange)`.

### Card

```css
background: var(--archie-surface);    /* #F1EFF8 */
border: 1px solid var(--archie-gray); /* #D2D3D9 */
border-radius: var(--radius-vault);   /* 12px */
padding: 1.5rem;
transition: all 0.3s cubic-bezier(.4, 0, .2, 1);
```

Hover: border becomes `--archie-orange`, `transform: translateY(-2px)`, subtle drop shadow.

### Buttons

**Primary** — Dark gradient, lifts on hover with orange glow.
```css
background: linear-gradient(135deg, #2A2A2D 0%, #1C1C1E 100%);
color: white;
border-radius: var(--radius-vault); /* 12px */
padding: 12px 24px;
```
Hover: `transform: translateY(-2px) scale(1.02)`, plus `box-shadow: 0 0 12px rgba(245,121,59,.2)`.

**Secondary** — 1px purple outline, fills on hover.
```css
background: transparent;
border: 1px solid var(--archie-purple);
color: var(--archie-purple);
border-radius: var(--radius-vault);
padding: 12px 24px;
```
Hover: solid purple background, white text.

### Tags & status

Tags use `--archie-soft` background with `--archie-purple` text — quiet, archival feel.

Status pills use `12% opacity` of the success/error color as background, full color for text and the dot.

### Shape

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 6px | Pills, chips |
| `--radius-md` | 8px | Inputs |
| `--radius-vault` | 12px | **Default** — cards, buttons |
| `--radius-lg` | 16px | Hero panels, large surfaces |
| `--radius-modal` | 28px | Modals only |

### Motion

| Token | Value | Use |
|---|---|---|
| `--ease-archie` | `cubic-bezier(.4, 0, .2, 1)` | Default — everything transitions over 0.3s |
| `--shadow-glow-orange` | `0 0 12px rgba(245,121,59,.2)` | Focus + hover indicator (the only shadow) |
| `--modal-slide-in` | `translateY(-50px) scale(.95)` | Modals enter from above with subtle scale |

Almost no shadows in rest state. Orange glows do the work of indicating interactivity.

---

## File index

```
assets/logos/
├── archie-color.svg                      # Primary mark (purple + gradient flame)
├── archie-color-light.svg                # White stroke + gradient flame, for dark bgs
├── archie-purple.svg                     # Mono purple
├── archie-white.svg                      # Mono white
├── archie-dark.svg                       # Mono dark
├── archie-orange.svg                     # Mono orange
├── wordmark-purple.svg                   # ARCHIE in purple
├── wordmark-white.svg                    # ARCHIE in white
├── wordmark-dark.svg                     # ARCHIE in dark
├── wordmark-orange.svg                   # ARCHIE in orange
├── lockup-horizontal-color-light.svg     # Default horizontal lockup, light bg
├── lockup-horizontal-color-dark.svg      # Default horizontal lockup, dark bg
├── lockup-horizontal-purple.svg          # Mono purple horizontal
├── lockup-horizontal-white.svg           # Mono white horizontal
├── lockup-horizontal-dark.svg            # Mono dark horizontal
├── lockup-vertical-color-light.svg       # Vertical lockup, light bg
├── lockup-vertical-color-dark.svg        # Vertical lockup, dark bg
├── lockup-vertical-purple.svg            # Mono purple vertical
├── lockup-vertical-white.svg             # Mono white vertical
└── lockup-vertical-dark.svg              # Mono dark vertical
```

---

*Archie Brand v1.0 · April 2026 · Maintained at bryan-w-murray.com*
