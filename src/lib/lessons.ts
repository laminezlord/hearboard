export type Check = { question: string; options: string[]; answer: number; why: string };

export type Step = {
  title: string;
  /** Read aloud when the step opens. */
  text: string;
  eq: string;
  x?: [number, number];
  y?: [number, number];
  check?: Check;
};

export type Lesson = { slug: string; title: string; summary: string; minutes: number; steps: Step[] };

const LINE_VIEW = { x: [-5, 5] as [number, number], y: [-12, 12] as [number, number] };
const PARA_VIEW = { x: [-4, 4] as [number, number], y: [-8, 14] as [number, number] };

export const LESSONS: Lesson[] = [
  {
    slug: "sounds",
    title: "How a graph sounds",
    summary: "Learn the sound key: pitch for height, left to right for x, and the bell for zero.",
    minutes: 3,
    steps: [
      {
        title: "Higher on the board sounds higher",
        text: "This is y equals x. As x goes from left to right, the line climbs, so the pitch climbs too. Listen for the sound moving from your left ear to your right ear.",
        eq: "x",
        ...LINE_VIEW,
      },
      {
        title: "Going down sounds like falling",
        text: "This is y equals negative x. Now the line falls from left to right, so the pitch falls.",
        eq: "-x",
        ...LINE_VIEW,
      },
      {
        title: "A flat line keeps one note",
        text: "This is y equals 4. y never changes, so you hear a single steady note.",
        eq: "4",
        ...LINE_VIEW,
      },
      {
        title: "The bell means zero",
        text: "This is y equals x minus 3. Listen for the bell. It rings where the line crosses zero, at x equals 3. Before the bell the tone is buzzy, because y is below zero. After it, the tone is smooth.",
        eq: "x - 3",
        ...LINE_VIEW,
        check: {
          question: "Where did the bell ring: near the left, the middle, or the right?",
          options: ["Near the left", "In the middle", "Towards the right"],
          answer: 2,
          why: "The line crosses zero at x equals 3, which is to the right of the middle.",
        },
      },
    ],
  },
  {
    slug: "slope",
    title: "Steep or gentle: slope",
    summary: "Hear the difference between a steep line and a gentle one.",
    minutes: 4,
    steps: [
      {
        title: "A gentle slope",
        text: "This is y equals a half x. For every step to the right, y only goes up by a half. The pitch rises slowly.",
        eq: "0.5x",
        ...LINE_VIEW,
      },
      {
        title: "A steeper slope",
        text: "This is y equals 2 x. Now y goes up by 2 for every step. The pitch climbs much faster.",
        eq: "2x",
        ...LINE_VIEW,
      },
      {
        title: "Negative slope",
        text: "This is y equals negative 2 x plus 1. The minus sign makes it fall. The number 2 makes it fall steeply.",
        eq: "-2x + 1",
        ...LINE_VIEW,
        check: {
          question: "Which equation has a line that falls gently?",
          options: ["y = 3x", "y = −0.5x", "y = −3x"],
          answer: 1,
          why: "A minus sign means falling, and a small number like 0.5 means gentle.",
        },
      },
    ],
  },
  {
    slug: "roots",
    title: "Where it crosses zero",
    summary: "Count the bells to find the roots of an equation.",
    minutes: 4,
    steps: [
      {
        title: "Two roots",
        text: "This is y equals x squared minus 4. Count the bells. There are two, at x equals negative 2 and x equals 2. These are the solutions of x squared minus 4 equals 0.",
        eq: "x^2 - 4",
        ...PARA_VIEW,
      },
      {
        title: "No roots",
        text: "This is y equals x squared plus 2. The tone stays smooth the whole time and no bell rings. It never reaches zero, so the equation x squared plus 2 equals 0 has no real solution.",
        eq: "x^2 + 2",
        ...PARA_VIEW,
      },
      {
        title: "Touching zero",
        text: "This is y equals bracket x minus 1, close bracket, squared. The curve comes down, touches zero at x equals 1, and goes back up. You hear the bell and the low knock together.",
        eq: "(x - 1)^2",
        ...PARA_VIEW,
        check: {
          question: "Play y = x² − 9 in your head. How many bells would ring?",
          options: ["None", "One", "Two"],
          answer: 2,
          why: "x squared minus 9 is zero at x equals negative 3 and x equals 3, so two bells ring.",
        },
      },
    ],
  },
  {
    slug: "parabolas",
    title: "Parabolas and turning points",
    summary: "Hear a U shape, an upside-down U, and what happens when you move one.",
    minutes: 5,
    steps: [
      {
        title: "A U shape",
        text: "This is y equals x squared. The pitch falls, a low knock marks the bottom, then the pitch rises again.",
        eq: "x^2",
        ...PARA_VIEW,
      },
      {
        title: "An upside-down U",
        text: "This is y equals negative x squared plus 4. The pitch rises to a high knock at the top, then falls.",
        eq: "-x^2 + 4",
        ...PARA_VIEW,
      },
      {
        title: "Moving it up",
        text: "This is y equals x squared plus 3. It's the same U, moved up by 3. Everything sounds higher, and the low knock comes at y equals 3.",
        eq: "x^2 + 3",
        ...PARA_VIEW,
      },
      {
        title: "Moving it right",
        text: "This is y equals bracket x minus 2, close bracket, squared. The same U, moved 2 to the right. The low knock now comes later, at x equals 2.",
        eq: "(x - 2)^2",
        ...PARA_VIEW,
        check: {
          question: "Where is the lowest point of y = (x − 2)²?",
          options: ["At x = −2", "At x = 0", "At x = 2"],
          answer: 2,
          why: "Subtracting 2 inside the bracket moves the curve 2 to the right, so the bottom is at x equals 2.",
        },
      },
    ],
  },
  {
    slug: "waves",
    title: "Waves: sine and cosine",
    summary: "Hear how a sine wave repeats, and how numbers change its height and speed.",
    minutes: 4,
    steps: [
      {
        title: "A sine wave",
        text: "This is y equals sine of x. The pitch rises and falls again and again, like a siren. Each bell is a place where it crosses zero.",
        eq: "sin(x)",
        x: [-7, 7],
        y: [-3, 3],
      },
      {
        title: "Taller waves",
        text: "This is y equals 2 sine of x. The number in front makes the wave taller, so the pitch swings further up and down.",
        eq: "2sin(x)",
        x: [-7, 7],
        y: [-3, 3],
      },
      {
        title: "Faster waves",
        text: "This is y equals sine of 2 x. The number inside makes it repeat twice as often. Count how many more bells ring.",
        eq: "sin(2x)",
        x: [-7, 7],
        y: [-3, 3],
        check: {
          question: "Which wave repeats fastest?",
          options: ["y = sin(x)", "y = 2 sin(x)", "y = sin(3x)"],
          answer: 2,
          why: "The number inside the brackets sets how often it repeats. sin of 3x repeats three times as often as sin of x.",
        },
      },
    ],
  },
];
