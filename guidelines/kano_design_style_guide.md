# Kano — Design Style & Visual Language Guide

> *Flow like water. Move with intention.*
> *A visual reference lives in `kano_design_cue_prototype.html`.*

## 1. Design Philosophy & Mood
Kano trades rigid, harsh digital grids for a serene, tactile workspace inspired by a quiet paddle downstream. Every surface, transition, and interaction is built around four core attributes:

- **Buoyant:** Cards and controls feel lightweight and suspended on water rather than bolted onto a flat plane.
- **Calm:** Soft slate-teal contrasts, generous breathing room, and organic curves minimize visual fatigue.
- **Tactile:** Frosted river-glass surfaces, subtle matte grain, and warm cedar accents give digital objects a crafted physical feel.
- **Unhurried:** Motion relies on gentle deceleration and sinusoidal drift rather than snappy, mechanical jumps.

---

## 2. Environment Moods
The system supports three seamlessly transitioning atmosphere themes controlled via `data-theme`:

| Mood | Attribute | Vibe | Base Background | Primary Ink | Accent Focus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Morning Mist** | `data-theme="morning"` | Crisp, airy daylight | `#F2F4F2` | `#1F3A3D` | Cedar Hull (`#B46A44`) |
| **Riverbank Pine** | `data-theme="pine"` | Grounded, shaded canopy | `#E6ECE7` | `#1E382D` | Warm Cedar (`#9E5938`) |
| **Dusk Paddle** | `data-theme="dusk"` | Quiet evening twilight | `#0E1B24` | `#E8F0F5` | Lantern Amber (`#F0B45A`) |

---

## 3. Color & Material Tokens

### Core Swatches
- **Foam Alabaster** (`#F2F4F2`): Matte daylight canvas with subtle tonal warmth.
- **River Glass** (`rgba(255, 255, 255, 0.58)`): Translucent frosted surface (`backdrop-filter: blur(18px) saturate(130%)`) with a crisp top highlight border.
- **Deep Current** (`#1F3A3D`): Primary slate-teal ink for headings and high-contrast focal elements.
- **Cedar Hull** (`#B46A44`): Warm satin wood accent used for active states, brand marks, and kinetic highlights.
- **Moss Bank** (`#5B7364`): Secondary grounded color for calm status indicators.
- **Lantern Amber** (`#F0B45A`): Warm luminous accent optimized for dark mode focus and dusk reflections.

### CSS Custom Properties (Morning Mist Default)
```css
:root {
  --bg-base: #F2F4F2;
  --surface-glass: rgba(255, 255, 255, 0.58);
  --surface-glass-strong: rgba(255, 255, 255, 0.78);
  --surface-border: rgba(31, 58, 61, 0.09);
  --surface-highlight: rgba(255, 255, 255, 0.85);

  --ink-primary: #1F3A3D;
  --ink-secondary: #536B6E;
  --ink-muted: #7C9294;

  --accent-cedar: #B46A44;
  --accent-cedar-soft: rgba(180, 106, 68, 0.12);
  --accent-moss: #5B7364;
  --accent-amber: #C98A3A;

  --shadow-buoy: 0 24px 48px -12px rgba(31, 58, 61, 0.16), 0 8px 16px -4px rgba(31, 58, 61, 0.06);
  --shadow-rest: 0 10px 30px -10px rgba(31, 58, 61, 0.08), 0 2px 6px rgba(31, 58, 61, 0.03);
}
```

### Surface Texture
- **Elevation:** Use soft, wide-spread layered shadows (`--shadow-rest` at rest, `--shadow-buoy` when lifted/dragged) paired with a `1px` top inner highlight (`inset 0 1px 0 0 var(--surface-highlight)`).
- **Matte Grain:** Apply a subtle radial-gradient dot pattern at `0.04` opacity on solid swatches to emulate natural paper or satin wood grain.
- **Border Radii:** Favor organic, rounded geometry—`rounded-full` for pills/buttons, `rounded-3xl` (`24px`) for cards, and `rounded-[32px]` for large containers.

---

## 4. Typography

| Role | Typeface | Weight / Style | Size / Line-Height | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Display** | `Fraunces` | Light (`300`) / Regular Italic (`400`) | `48px–64px` / `1.08` | Hero statements, section titles, brand wordmark |
| **Body & UI** | `Plus Jakarta Sans` | Regular (`400`) – SemiBold (`600`) | `15px` / `1.6` | Descriptions, navigation, card content |
| **Metadata** | `Plus Jakarta Sans` | Medium (`500`) + `tabular-nums` | `11px–14px` / `1.4` | Timestamps, counts, hex codes, indices |

---

## 5. Motion & Interaction Physics

### Easing Curves
1. **Paddle Stroke** (`cubic-bezier(0.16, 1, 0.3, 1)`, `~1.15s`): Strong initial pull that glides smoothly to a stop. Ideal for drawer transitions, ripple expansions, and entering elements.
2. **Drift** (`ease-in-out` sinusoidal float, `2.4s–7s`): Ambient vertical bobbing (`±6px`) and micro-rotation (`0.6deg`). Used sparingly for floating badges and idle status indicators.
3. **Buoy Settle** (`cubic-bezier(0.34, 1.56, 0.64, 1)`, `~0.65s–1.35s`): Gentle overshoot spring simulating an object bobbing back to equilibrium on water. Used when releasing dragged cards.

### Buoyant Drag-and-Drop Behavior
When users drag a task card inside the virtual kanban board:
- **On Grab:** Scale up slightly (`scale(1.035)`), lift vertically (`-4px`), switch shadow to `--shadow-buoy`, and tint the border to `--accent-cedar`.
- **While Moving:** Tilt the card dynamically based on horizontal drag velocity (`vx * 0.75`, clamped between `-10deg` and `+10deg`) so it leans like a canoe entering a turn. Emit soft expanding wake rings along its path.
- **On Release:** Smoothly settle back to `rotate(0deg) scale(1)` using the **Buoy Settle** spring curve and emit a final resting ripple.

### Ambient Water Canvas
- A full-viewport HTML5 `<canvas>` renders gentle flowing sine-wave current lines and drifting radial caustic light patches.
- Clicking anywhere on the background or interactive tokens spawns concentric expanding water ripples.