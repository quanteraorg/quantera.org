# Design tokens: "Quantera Light 3D"

Tokens live in `frontend/public/qds/tokens.css`, loaded by `index.html`. They use new names only (`--q-*`), so they don't change
existing pages. Components in `frontend/src/ds` are built on them. Every token has a light value (the default) and a dark value.

## Colour roles (owner decision)
| Role | Token | Use |
|---|---|---|
| Gain | `--q-up` (fill), `--q-up-ink` (text) | Gains only. Always with a `+` sign and ▲ |
| Loss / risk | `--q-dn`, `--q-dn-ink` | Losses or risk only. Always with a `−` sign and ▼ |
| Neutral / info | `--q-info`, `--q-info-ink` | Neutral facts, info chips, "Sample" labels |
| Brand | `--q-gold`, `--q-gold-ink` | Brand accent, primary buttons |
| Link / focus | `--q-link`, `--q-focus` | Links and focus rings |

No coral, orange or teal anywhere, because coral reads as "down". Gradient stat cards use only these hues, as soft tints with ink text.

## Contrast (WCAG 2.2, text needs 4.5:1)
Light theme (canvas `#E2E3E6`, surface `#F4F5F7`, raised `#FFFFFF`):

| Text token | Value | Canvas | Surface | Raised |
|---|---|---|---|---|
| ink | #121318 | 14.46 | 17.01 | 18.55 |
| ink-2 | #464A55 | 6.90 | 8.12 | 8.86 |
| up-ink | #0F6633 | 5.51 | 6.48 | 7.07 |
| dn-ink | #A30F1C | 6.19 | 7.29 | 7.95 |
| gold-ink | #6E5418 | 5.56 | 6.54 | 7.13 |
| info-ink | #5B2BC4 | 6.32 | 7.44 | 8.12 |
| link | #1C47C9 | 5.86 | 6.89 | 7.52 |

Dark theme (canvas `#0B0D12`, surface `#141821`, raised `#1B202B`):

| Text token | Value | Canvas | Surface | Raised |
|---|---|---|---|---|
| ink | #F2EEE6 | 16.80 | 15.35 | 14.09 |
| ink-2 | #A3ABBB | 8.42 | 7.70 | 7.06 |
| up-ink | #34D06F | 9.62 | 8.79 | 8.07 |
| dn-ink | #FF6B6D | 7.01 | 6.41 | 5.88 |
| gold-ink | #D4B57A | 9.89 | 9.04 | 8.30 |
| info-ink | #B79BFF | 8.46 | 7.74 | 7.10 |
| link | #6FA3FF | 7.74 | 7.07 | 6.49 |

Gradient stat cards, measured on the darker gradient stop:
- Light: ink 11.84 to 14.06, ink-2 5.65 to 6.71.
- Dark: ink 7.14 to 10.01, ink-2 5.28 to 7.41.
- The lowest coloured text is up-ink on the loss card, at 4.52.

Other pairs:
- White on the gain fill `#15803D`: 5.02. White on the loss fill `#C8102E`: 5.88.
- Focus ring against the canvas: 5.86 (light) and 7.74 (dark). The non-text minimum is 3:1.
- Floating sidebar: text 15.32, gold counts 9.02.

`--q-up` (`#22C55E`) and `--q-dn` (`#FF4D4F`) are for fills, bars and icons, not small text on the light canvas.

## Type
- Display: Fraunces. Text: Manrope.
- Figures and labels: IBM Plex Mono, latin, 400 and 500.
- All three are self-hosted in `frontend/public/fonts` under the SIL Open Font License, with no Google Fonts CDN.

## Shape, space, motion
- Radii: cards 28/32/36 px, inputs 14 px, chips 10 px, pills fully round. Spacing uses 4 px steps (`--q-sp-*`).
- Shadows: `--q-shadow-1..3`, two or three soft layers each, plus `--q-shadow-press` for pressed buttons.
- Motion:
  - `--q-dur-fast/base/slow` are 120, 200 and 360 ms.
  - The easings are out, in-out and spring.
  - Under `prefers-reduced-motion` every duration, lift and press becomes 0.
