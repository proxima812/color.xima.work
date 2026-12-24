# Contributing

Bug reports, new gradients and fixes are welcome. Small pull requests with one change each get merged fastest. For a bigger feature, open an issue first, so nobody builds something that does not fit.

## Set up

You need [Bun](https://bun.sh), and Google Chrome for the browser tests.

```bash
bun install
bun run dev
```

## Add a gradient

1. Add a rule to `src/styles/gradients.css`, inside the `@layer utilities` block, next to gradients of the same kind:

   ```css
   .radial-linear-peach-dusk {
     background-image: linear-gradient(135deg, #ffd9b8 0%, #ff9a8b 50%, #7a5cff 100%);
     background-origin: border-box;
     border: 1px solid rgba(122, 92, 255, 0.2);
   }
   ```

   The class is always `radial-` and the name, whatever kind of gradient it is: agents and the shadcn/ui registry count on that.

   The border is optional. If there is one, keep `background-origin: border-box`, or a thin line of the opposite color shows along the edge.

2. Add an entry to the end of `src/data/colors.json`. `index` is the last one plus 1:

   ```json
   {
     "id": "linear-peach-dusk",
     "name": "linear-peach-dusk",
     "index": 388,
     "className": "radial-linear-peach-dusk"
   }
   ```

   The start of the name picks the category: `glow-`, `mesh-`, `linear-`, `radial-`, `conic-`, `repeating-`, `multi-stop-`, `transparent-`, `border-`, `noise-overlay-`, `femme-`, `masc-` or `flag-`. The id becomes the page address, so it never changes later.

3. Run `bun run mcp:build`, so the MCP server knows the gradient too, and commit the changed files. It opens Chrome for a moment to take a small picture of every gradient.

4. Run `bun run og:pages` and commit the new file in `public/og/` together with `scripts/og-pages.json`. It is the picture people see when someone shares a link to the gradient. The command opens Chrome too, and makes only what is missing or changed.

The CSS, Tailwind and React code, the page, the similar gradients and the search all come from these two entries. There is nothing else to write.

What gets accepted: a gradient that looks clearly different from the ones already here, with colors that blend without a muddy gray middle. Compare it in the gallery with **Find by color** first.

## Before you open a pull request

```bash
bun run check
bun run lint:ui
bun run test
bun run build
bun run test:e2e
```

CI runs the same commands, in Chrome. To test Safari's engine or Firefox, run `bunx playwright-core install webkit firefox` once, then `E2E_BROWSER=webkit bun run test:e2e`.

If you changed anything in `mcp/`, `src/lib/color/`, `src/data/` or `gradients.css`, run `bun run mcp:build` as well: CI fails when the bundle is out of date. If you changed a gradient or a ready palette, run `bun run og:pages` too: `bun run test` names the link preview pictures that are missing or out of date.

`bun run lint:ui` is [ui-craft-detect](https://github.com/educlopez/ui-craft), a small checker that reads the files and sends nothing. Errors fail CI, warnings do not. When it is wrong about a line, put `ui-craft-detect-ignore-next-line` and the reason in a comment above; exceptions for a whole file or rule are in `.uicraftrc.json`, with reasons too.

For interface changes, add a screenshot and read [DESIGN.md](DESIGN.md): the interface stays gray, so the gradients are the only color on the page. Color math belongs in `src/lib/color`, with a unit test.

## License

Code you contribute is under the [MIT license](LICENSE), gradients are CC0.
