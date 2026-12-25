# Hearboard

**Graphs you can hear.** Hearboard turns a maths graph into sound, so students who are blind or have low vision can learn graphs by ear.

Type or say an equation, like `y = x² − 4`, and listen:

| Sound | Meaning |
| --- | --- |
| Pitch | How high the graph is. Higher on the board, higher note |
| Left ear to right ear | x, from the left edge to the right edge |
| Smooth tone / buzzy tone | Above zero / below zero |
| Bell | The graph crosses zero (a root) |
| Low knock / high knock | A lowest / highest turning point |
| Click | The graph meets the y-axis |
| Hiss | A break, where the graph has no value |

## Features

- **Hear a graph.** Play the whole graph, or explore it point by point with the arrow keys, a mouse or a finger. The cursor stops at every landmark.
- **Describe it.** A plain-English description of the shape, roots, turning points and symmetry, worked out from the maths (no AI needed).
- **Say it.** Speak an equation or a command such as "play", "roots" or "slower" (Chrome, Edge and Safari).
- **Lessons.** Five short lessons that read themselves out: the sound key, slope, roots, parabolas and waves.
- **Ear practice.** Mystery graphs: hear one and pick the equation, count the bells, or say which way a line goes.
- **For teachers.** Make a set of graphs and share one link. Save any graph's sound as a WAV file to send on WhatsApp. Snap a worksheet and AI finds the equations in it.
- **Accessible by design.** Every action works with a keyboard, screen readers get live updates, the app can speak for itself or stay quiet for screen-reader users, and there are high-contrast and bigger-text settings. Type is Atkinson Hyperlegible, made by the Braille Institute.

Keys: `Space` play or stop, `E` explore, `R` next root, `T` next turning point, `Y` y-intercept, `D` describe.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000 and put headphones on.

Everything except photo reading works without any keys. For photo reading, copy `.env.example` to `.env.local` and add a Gemini API key from https://aistudio.google.com/apikey. If a model is busy or has no free quota, the app tries the next one.

## How it works

- `src/lib/math.ts` parses equations with math.js, turns them into words for speech ("x squared minus 4") and turns speech back into maths.
- `src/lib/analyze.ts` samples the function, finds roots, turning points, breaks and the y-intercept, picks a sensible view and writes the description.
- `src/lib/sound.ts` builds the sound with the Web Audio API: two oscillators (smooth and buzzy) whose pitch and stereo position follow the curve, plus short sounds for each landmark. The same code renders a WAV file offline.
- `src/app/api/read/route.ts` sends a worksheet photo to Gemini and checks every equation it returns before showing it.

Built with Next.js, React, TypeScript, Tailwind CSS, math.js, the Web Audio API and the Web Speech API.

## Credits

AI tools used: Claude helped design and write the code and the demo video. Gemini reads equations from photos inside the app. Kokoro made the narration voice in the demo video.
