# Responsive layout and device coverage

## Goal

The phone UI should preserve its product layout while adapting its available space to different CSS viewports. The 392 × 818 CSS-pixel viewport reported by the project owner is one real-device reference, not a hard-coded target and not a claim of universal device support.

## Layout invariants

- Keep the existing home-screen app grid at four columns; do not change its product structure merely because a device is wider or narrower.
- Keep the phone shell capped at 440 CSS px on wide viewports.
- Let the shell use the dynamic viewport height (`100dvh`) with a `100vh` fallback so browser chrome expansion/collapse can be reflected by modern browsers.
- Preserve the existing safe-area padding based on `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)`.
- Keep content areas independently scrollable; do not globally disable page or component scrolling.
- Do not use device pixel dimensions as CSS layout dimensions. Browser layout is based on CSS pixels.

## Automated viewport matrix

The Playwright responsive suite checks these CSS viewport sizes:

| Profile | Viewport |
|---|---:|
| Compact phone | 320 × 568 |
| Narrow phone | 360 × 800 |
| Owner reference device | 392 × 818 |
| Large phone | 430 × 932 |
| Tablet portrait | 768 × 1024 |

The responsive tests currently verify shell containment, document/home horizontal overflow, the existing four-column home app grid, and screen containment within the phone shell.

The existing functional/browser tests continue to run at their established 390 × 844 viewport. Responsive geometry checks run separately across the matrix.

## Known limits and follow-up validation

- DPR and physical display resolution are not required for CSS viewport layout and were not reported by the owner.
- Automated Chromium viewport tests do not replace testing on Safari iOS, Chrome Android, embedded webviews, or unusual browser zoom settings.
- Virtual-keyboard behavior must be checked on real devices. The visual viewport and keyboard can behave differently across browser engines; do not claim keyboard compatibility based only on desktop emulation.
- Safe-area insets are preserved in CSS, but automated desktop browser runs do not reproduce every notch, rounded-corner, or gesture-navigation environment.
- Landscape mode, very short viewports, text zoom, and user-installed custom CSS need additional regression coverage.

## Change policy

Prefer the smallest local CSS correction that preserves current product structure. Do not redesign the home grid, dock, or app navigation as part of generic viewport support. Every responsive fix must run both the existing browser suite and the responsive viewport suite before it is considered ready.

### Widget style ownership (consolidation candidate)

Desktop card sizing, looks and common image-fit declarations belong in desktop.css. Ins list, polaroid and vinyl-specific presentation belong in ins.css. Timetable list internals belong in schedule-widget.css; it reuses the Ins header. Do not add widget-fit.css as another permanent override layer. Preserve home/live-preview scope, intentional small-card behavior and user inline look precedence; verify computed styles with responsive-layout.spec.js across the existing viewport matrix. The existing memo background container-unit basis differs from text basis; the baseline preserves it rather than silently changing product appearance. Candidate becomes adopted policy only after review and merge.
