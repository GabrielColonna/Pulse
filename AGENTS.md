# Agent instructions

## UI design and styling

- Treat UI work as both implementation and visual-design work. Infer the intended hierarchy and make reasonable, directly related refinements so the finished component feels cohesive; do not wait for the user to enumerate every affected detail.
- Before styling, inspect the component's markup, its complete set of child elements and states, the applicable responsive rules, and nearby UI patterns. Consider headings, labels, controls, icons, spacing, borders, and interaction states together—not only the exact element named in the request.
- When changing the scale or density of a component, bring related content into proportion. Use the existing typography and spacing scale as a reference, and adjust descendant headings, helper text, labels, controls, padding, and gaps where needed to preserve a clear visual hierarchy.
- Check the complete component in its relevant states, including expanded/collapsed and empty/populated states when applicable. Verify relevant mobile sizes and compact viewports as well as desktop when the change affects responsive styling.
- Preserve readability, contrast, keyboard access, and usable touch targets while refining visual density. Reuse existing design tokens and patterns; avoid unrelated restyling or introducing a new visual language for a local change.
- Validate visual changes with the narrowest relevant UI test and, when available, inspect the rendered result at the affected viewport sizes. Add or update focused tests for important responsive behavior or regressions.
