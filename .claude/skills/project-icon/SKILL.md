---
name: project-icon
description: Generate a square icon for a project on the /projects page, using OpenRouter and the Gemini Flash image model, in the site's engineering-sketch style (white background, gray outlines, single #1565C0 blue accent). Use when the author adds a project to data/projects.yaml or asks to (re)generate or rework a project icon, optionally based on a photo of the real device.
---

# Generate a project icon

Project tiles on `/projects` show an 80px square icon on the left
(`themes/pixel/layouts/_default/projects.html`). Icons share the visual language of the
blog covers (`pipeline/steps/images.ts`), but are square, text-free, and limited to one or
two bold objects so they read at small size.

## Workflow

1. **Read the project.** Take the entry from `data/projects.yaml` and, for GitHub projects,
   skim the README (`gh api repos/<owner>/<repo>/readme -H "Accept: application/vnd.github.raw"`).
2. **Write a concrete scene.** Name the one or two objects to draw and say which single
   element gets the blue accent, e.g. "a front-loading washing machine with a phone next
   to it showing a notification bubble; the notification bubble in blue". Pick the most
   recognizable physical object: a thermostat project gets a thermostat.
3. **Run the generator** from the repo root:

   ```sh
   $ node --no-warnings .claude/skills/project-icon/generate-icon.ts <slug> "<scene>" [--ref <image>]
   ```

   It writes `static/img/projects/<slug>.webp` (240x240) and keeps the full-size original
   in `tmp/project-icons/` (gitignored).
4. **Wire it up** if new: add `icon: /img/projects/<slug>.webp` to the project entry.
5. **Look at the result and show it to the author.** Point out defects (filled
   silhouettes instead of outlines, a wrong accent color, text, objects too small), then
   wait for feedback rather than regenerating repeatedly.

## Tips learned the hard way

- **Reference images work well.** When the author gives a photo or screenshot of the real
  device, pass it with `--ref` and describe the object as "the device from the reference
  photo, ..." plus its key features. To edit a previous attempt instead of starting over,
  pass its raw original from `tmp/project-icons/` as `--ref` and describe the change.
- **Say "outline only, NOT filled"** for animals and characters; the model likes solid
  silhouettes.
- **Wide objects come out tiny.** Ask for the object "drawn LARGE so it spans the full
  width of the square".
- **Name the accent color**: add "in cobalt blue #1565C0, no teal or green" if the model
  drifts.
- **The model cannot count.** For exact repeated details (e.g. a 2:2:2 clock display),
  generate the drawing, then draw the detail on top of the raw image with sharp (from
  `pipeline/node_modules`) via an SVG overlay and re-export the 240px webp.
- Ask for no readable digits or letters: the style forbids text, and the model misspells it.
