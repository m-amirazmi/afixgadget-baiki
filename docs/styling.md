# UI styling

Use the project's sharp-corner visual style consistently across the UI.

- Keep all UI elements square-cornered: buttons, pills and badges, inputs,
  selects, dropdowns and popovers, menu items and their selected/focused states,
  cards, skeletons, and other surfaces.
- Use Tailwind's `rounded-none` when specifying a component's corner style. Do
  not introduce `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-full`, or
  arbitrary `rounded-[...]` classes.
- Keep shared UI primitives square by default. Avoid adding local rounded
  overrides when using them.
- Selected and focused states may change color, border, or outline, but must
  remain square.

`app/globals.css` enforces zero border radius globally. Component classes should
still express the intended style with `rounded-none` rather than relying only
on that global override.
