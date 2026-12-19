# Agent Guidelines

## Local Development URL

- Always use `http://pybricks-control-center.localhost:3000/` when opening, previewing, or verifying the web app in the browser (never `http://localhost:3000/`).

## UI SDK

- Before using `@ui-sdk/*`, follow the `ui-sdk` skill if installed, and read `packages/ui/node_modules/@ui-sdk/react/docs/llms.txt`.

## Card Styling

- Do not add a colored left border to cards; it looks like AI slop.

## Typography & Contrast

- Never combine very small text (`text-xs`, `text-[11px]`, `text-[10px]`) with muted colors (`text-muted-foreground` or low opacity) — the combined size and low contrast makes text hard to read.
- Use at least `text-sm` for body copy, checklists, descriptions, and any `text-muted-foreground` text.
- When compact `text-xs` labels or metadata are needed, pair them with full-contrast `text-foreground`.
- Give icon-only buttons a tooltip describing their action, and an accessible name.
- Keep tooltip text short: use an action such as "Rename", not "Rename <thing name>".

## Contextual Copy

- Write UI copy with its surrounding context in mind. Avoid spelling out information that is already clear from a control's placement or nearby interface, such as adding "All" to actions in the all-hubs controls.

## Pybricks Terminology

- Stay true to official [Pybricks documentation](https://docs.pybricks.com/en/stable/) terminology across UI copy, docs, comments, and code identifiers.
- For example, use [Motors with rotation sensors](https://docs.pybricks.com/en/stable/pupdevices/motor.html#motors-with-rotation-sensors) (not "Encoded Motors"), `DCMotor` / "Motors without rotation sensors" for simple DC motors, and official device names such as "Color and Distance Sensor", "Color Sensor", "Force Sensor", and "Ultrasonic Sensor".
