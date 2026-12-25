# Component structure

Every component lives in its own folder:

```
ComponentName/
  index.tsx                 JSX/UI only — no fetch/adapter/query calls,
                            no formatting or business logic, no inline
                            Tailwind class strings
  useComponentName.ts       all state, effects, handlers, adapter/query
                            calls, navigation and derived/view-model data
                            (omitted only when a component has zero logic)
  ComponentName.styles.ts   all Tailwind class strings, semantically named
  ComponentName.constants.ts  only where real constants exist
  ComponentName.types.ts    props types where non-trivial
```

Locations:

- `components/` — shared primitives (Shell, LoginForm, StatusPill,
  Providers, RibbonWIcon, WaselLockup, BackToMore, RouteMap, SignaturePad,
  icons).
- `components/screens/` — one screen component per route. Route files in
  `app/**/page.tsx` are thin server components that only render the screen;
  the screen itself is the client component, so server/client boundaries
  are preserved (pages were client components before, screens are now).
- `components/sections/` — the More/Profile-Hub sub-screens
  (Reports/Companies/Merchants/Staff/Notifications sections) plus
  `shared.ts` (permission helpers + `useTenants`, not a component).

Hooks call the adapter/query layer (`lib/queries`, `lib/adapters`);
`index.tsx` never does. Hooks also precompute labels (`labels.*` from
`lib/i18n`), a bound `format` presenter (from `lib/models/format`), and
view-model rows, so index files only render. The only inline arrows left
in index files delegate to a hook handler with the row item as argument,
e.g. `onClick={() => onApproveHandover(h)}`.

Documented exceptions:

- `icons/` stays one module inside its folder (20 glyphs; splitting them
  into 20 folders would be pure churn). Zero logic, so no hook file.
- `WaselLockup` has zero logic, so no hook file.
- `Providers` renders no classes, so no styles file.
- `app/reports/page.tsx` is a redirect-only server page, no screen.
- `app/layout.tsx` stays a server component (metadata/fonts) and renders
  the client `Providers`.
