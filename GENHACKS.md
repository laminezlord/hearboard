# Hearboard: GenHacks submission

Deadline: Saturday 26 December 2026, 11:00 PM Lagos time (5:00 PM Eastern).

- **Name:** Hearboard
- **Tagline (short description):** Graphs you can hear. Hearboard turns maths graphs into sound so blind and low-vision students can learn them by ear.
- **Track:** Open (education and accessibility)
- **Video:** upload `submission/hearboard-demo.mp4` to YouTube (Unlisted is fine, embedding on) and add `submission/hearboard-demo.srt` as its English captions.
- **Thumbnail:** `submission/thumbnail.png`
- **Built with:** next.js, react, typescript, tailwind-css, mathjs, web-audio-api, web-speech-api, gemini, vercel
- **Links:** your live Vercel link and your public GitHub repo

## Project story

Copy everything below this line into the Devpost story box.

## Inspiration

Maths textbooks have graphs on almost every page, and almost all of them can only be seen. The usual alternative, raised tactile graphics, takes time to make, often needs a professional, costs money, and can't change during a lesson (Hahn, Mueller & Gorlewicz, NSF-funded research).

Here in Nigeria it's worse. A blind student in the South-East told ICIR Nigeria he didn't sit maths in his WAEC exam because "you know those signs in Mathematics, we cannot understand them." This year, the Resource Centre for the Blind in Yaba, Lagos, said learners with visual impairment still face barriers in maths because of a lack of specialised materials and assistive devices.

Research has shown that blind listeners can understand line graphs turned into sound. But a 2025 study found that screen-reader users rarely come across this kind of sound online. Most tools stay in research labs. I wanted something a student in Lagos could open on a cheap phone today.

## What it does

Hearboard turns any graph of y in terms of x into sound.

- **Hear it.** Type an equation like `x^2 - 4`, or say "y equals x squared minus four". Hearboard plays the graph from left to right:
  - Pitch follows the height, and the sound moves from your left ear to your right.
  - A smooth tone means above zero. A buzzy tone means below zero.
  - A bell rings wherever the graph crosses zero. A low or high knock marks each turning point. A click marks the y-axis.
- **Explore it.** The arrow keys, a mouse or a finger move along the curve. Hearboard stops at every root and turning point and reads out each point, like "x negative 2, y 0, crosses zero". Shortcuts jump straight to the next root (R) or turning point (T).
- **Describe it.** Press D for a plain description, for example: "A U-shaped curve, called a parabola. It crosses zero 2 times, at x equals negative 2 and 2. A low turning point at x equals 0, where y is negative 4." Hearboard works this out from the maths itself, so it's always correct and needs no AI or internet.
- **Lessons.** Five short lessons that read themselves out: the sound key, slope, roots, parabolas, and sine waves.
- **Ear practice.** A mystery graph plays and you pick the equation, count the bells, or say which way a line goes. The picture stays hidden until you answer.
- **For teachers.** Make a set of graphs and send one link on WhatsApp; it opens on the student's phone, ready to play. Save any graph's sound as a WAV file. Or snap a worksheet and AI (Gemini) finds the equations. The teacher checks them before they're added.

There's no app to install and no account. It also works with a screen reader: every action is reachable by keyboard and updates are announced. The app can speak with its own voice or stay quiet for screen-reader users. There are high-contrast and bigger-text modes, and the font is Atkinson Hyperlegible, made by the Braille Institute for readers with low vision.

## How I built it

- **Next.js, React, TypeScript and Tailwind CSS**, hosted on Vercel.
- **math.js** parses the equation. My own code turns it into speech ("bracket x minus 2, close bracket, squared") and turns speech back into maths.
- **Graph analysis:** Hearboard samples the function and finds roots, turning points, breaks and the y-intercept with bisection and golden-section search. It then picks a view that shows them and writes the description.
- **Web Audio API:** two oscillators (smooth and buzzy) follow the curve's pitch and stereo position, with short sounds for each landmark. The same code renders an offline WAV file.
- **Web Speech API** for the app's voice and for voice input.
- **Gemini** reads equations from worksheet photos. If one model is busy or out of free quota, Hearboard tries the next. Every equation Gemini returns is checked by the parser before it's shown.

**AI tools:** Claude helped me design and write the code and make the demo video. Gemini reads photos inside the app. The video's narration is an AI voice (Kokoro).

## Challenges I ran into

- **Making two lines sound different.** If every graph fills the whole pitch range, y = 2x and y = 0.5x sound the same. Lessons and practice therefore use fixed scales, so steepness is something you can hear.
- **Not talking over the sound.** The app finishes speaking before a graph plays, and screen-reader users can turn the app voice off so they don't hear everything twice.
- **Finding the right view automatically.** A cubic on −10 to 10 sounds almost flat in the middle, so Hearboard zooms to where the roots and turning points are.

## What I learned

Sound can carry a lot of a graph's meaning if you keep the code small and consistent. A few sounds (pitch, a bell and two knocks) are enough to understand most school graphs.

## What's next

- Test it with blind students and their teachers at a school in Lagos, and change it based on what they say.
- Add Yoruba, Hausa and Igbo voices and commands.
- Add more WAEC topics: two graphs at once, inequalities and real data.
- Make it work fully offline as an app you can install from the browser.

## Sources

- Hahn, Mueller & Gorlewicz, *The Comprehension of STEM Graphics via a Multisensory Tablet Electronic Device by Students with Visual Impairments*: https://par.nsf.gov/biblio/10655530
- ICIR Nigeria, *Abandoned to fate: Strife-filled lives of visually impaired pupils in Nigeria's South-East (Part 1)*: https://www.icirnigeria.org/abandoned-to-fate-strife-filled-lives-of-visually-impaired-pupils-in-nigerias-south-east-part-1/
- AllAfrica, *Nigeria: Experts Calls for Inclusive Mathematics Education* (July 2026): https://allafrica.com/stories/202607150645.html
- Walker et al., *A comparison of sonification mappings*: https://wirelessrerc.gatech.edu/sites/default/files/publications/walker_et_al_-_a_comparison_of_sonification_mappings.pdf
- W4A 2025 paper on sonification and screen-reader users: https://faculty.washington.edu/wobbrock/pubs/w4a-25.01.pdf
