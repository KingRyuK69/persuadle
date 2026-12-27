import type { EnemyName } from "../world/enemies";

export const SECTIONS = [
  ["story", "Story"],
  ["guide", "Field guide"],
  ["next", "Coming next"],
  ["maker", "Maker"],
] as const;

export interface Chapter {
  id: string;
  /** The picture behind the words, from public/art. */
  picture: string;
  place: string;
  title: string;
  story: readonly string[];
  facts?: readonly (readonly [label: string, value: string])[];
  /** Position on the map picture, from 0 to 1. */
  onMap: { left: number; top: number };
}

export const CHAPTERS: readonly Chapter[] = [
  {
    id: "hush",
    picture: "stair",
    place: "The Lantern Valley",
    title: "It started with a bell nobody rang",
    story: [
      "Words hold this valley together. A name keeps a person whole. A promise keeps a bridge standing.",
      "A hundred years ago a silence came up from under the hill, and it is still spreading. People call it the Hush. Whoever it touches forgets their own story, a little at a time, until they turn to stone.",
    ],
    onMap: { left: 0.387, top: 0.22 },
  },
  {
    id: "town",
    picture: "guild",
    place: "Lanternrest",
    title: "One town kept its lamps lit",
    story: [
      "Maela runs the Guild of Speakers from the big hall on the square. She has one pen, one ledger, and far more trouble than people.",
      "You sign the book. She looks at you for a while, and writes the letter F.",
    ],
    facts: [
      ["You start as", "Rank F"],
      ["The top of the ledger", "Rank S"],
    ],
    onMap: { left: 0.5, top: 0.79 },
  },
  {
    id: "dewfield",
    picture: "dewfield",
    place: "Dewfield",
    title: "First, the jelly problem",
    story: [
      "It was good farmland until the slimes found it. They hop, they pile on, and they never learn.",
      "This is where you find out what your hands can do: three cuts, a dash, and the element you were born with.",
    ],
    facts: [
      ["You will meet", "Dew slimes"],
      ["Their trick", "Coming in groups"],
    ],
    onMap: { left: 0.72, top: 0.587 },
  },
  {
    id: "quarry",
    picture: "quarry",
    place: "Hollow Quarry",
    title: "Stones that remember songs",
    story: [
      "Songstone grows here. Hold a piece to your ear and you can still hear the voices the Hush took.",
      "Hammer enough of it into your blade and the blade starts to hum.",
    ],
    facts: [
      ["You take home", "Songstone"],
      ["It makes", "A stronger blade"],
    ],
    onMap: { left: 0.26, top: 0.607 },
  },
  {
    id: "stable",
    picture: "stable",
    place: "Toma's Stable",
    title: "A horse with opinions",
    story: [
      "Toma doesn't sell horses to strangers. Ask about Bramble like you mean it, and the price comes down with every honest word.",
      "Shout at him, and it doesn't.",
    ],
    facts: [
      ["Your weapon", "Good questions"],
      ["Your prize", "Bramble"],
    ],
    onMap: { left: 0.441, top: 0.737 },
  },
  {
    id: "run",
    picture: "run",
    place: "The Lantern Run",
    title: "Eleven rings before dark",
    story: [
      "Guild riders once carried light to every village before sunset. Golden rings still mark the road they took.",
      "Nobody has ridden it since the Hush. Somebody should.",
    ],
    facts: [
      ["Time to beat", "30 seconds"],
      ["Then beat", "Yourself"],
    ],
    onMap: { left: 0.557, top: 0.667 },
  },
  {
    id: "hollow",
    picture: "hollow",
    place: "Gloop's Hollow",
    title: "The king who swallowed the light",
    story: [
      "Old Gloop drank the valley's last barrel of lantern oil. Then he found a crown, and it went to his head. All of him is head.",
      "The ground shakes where he lands. Watch his shadow, jump, and swing while he is flat.",
    ],
    facts: [
      ["Boss", "Old Gloop, level 5"],
      ["Bring", "Good timing"],
    ],
    onMap: { left: 0.733, top: 0.327 },
  },
  {
    id: "clearing",
    picture: "clearing",
    place: "The Silent Clearing",
    title: "No sword can help this one",
    story: [
      "Oren lit every lantern on this road until the Hush turned him half to stone. He is still in there. He needs someone to talk to.",
      "Go on, say something. This is the same Oren you meet in the game, and your words change how much he trusts you.",
    ],
    onMap: { left: 0.5, top: 0.487 },
  },
  {
    id: "stair",
    picture: "hall",
    place: "The Silent Stair",
    title: "Then the hill opens",
    story: [
      "Three floors of people who stopped speaking. They stand very still, until you come close.",
      "The Hall of Names. The Listening Gallery. And at the bottom, the Cold Bell.",
    ],
    facts: [
      ["Dungeon", "Three floors"],
      ["Opens", "After chapter one"],
    ],
    onMap: { left: 0.387, top: 0.215 },
  },
  {
    id: "edrane",
    picture: "edrane",
    place: "Under the Cold Bell",
    title: "He told them all to be quiet",
    story: [
      "Edrane was the knight on watch the night the Hush arrived. Something went wrong, and in a hundred years he has never said what.",
      "When he is hurt, he gets faster. When he falls, listen to what he says.",
    ],
    facts: [
      ["Boss", "Edrane, level 9"],
      ["His charge", "Hide behind a pillar"],
    ],
    onMap: { left: 0.387, top: 0.212 },
  },
];

export const FIRST_STEPS = [
  [
    "Choose who you are",
    "Wren rides the wind, Kai hits with fire, Suri bends water and Ash knows the dark. The element decides how your skill and ultimate look.",
  ],
  ["Find Maela", "Follow the gold arrow to the guild hall and sign the book."],
  [
    "Clear Dewfield",
    "Five slimes. Tap attack three times in a row, because the third cut is the hardest.",
  ],
  [
    "Mine songstone",
    "Four pieces from the quarry. Spend spare ones on your blade, from the guild card.",
  ],
  [
    "Talk Toma into a horse",
    "Speak out loud or type. The kinder your questions, the lower his price.",
  ],
  ["Ride the Lantern Run", "Under thirty seconds. Gallop all the way and cut the corners."],
  [
    "Take the crown off Old Gloop",
    "Then visit Oren, and go and see what is ringing under the hill.",
  ],
] as const;

export const TIPS = [
  "Losing costs you nothing. You wake up safe, with everything you had.",
  "A dash can't be hit for a moment. Use it when the ground glows.",
  "Stay out of trouble for four seconds and you start to heal.",
  "Your ultimate fills up as you land hits.",
  "You can't fight from the saddle. Attack makes you jump down.",
  "Places you have visited are on the map. Open it to travel back at once.",
] as const;

export const MONSTERS: readonly {
  id: EnemyName;
  name: string;
  level: string;
  picture: string;
  focus: string;
  about: string;
  advice: string;
}[] = [
  {
    id: "slime",
    name: "Dew slime",
    level: "1 to 3",
    picture: "dewfield",
    focus: "50% 60%",
    about: "Soft, cheerful and rude about personal space. They come in four colours.",
    advice: "keep moving, and let them bunch up before you use your skill.",
  },
  {
    id: "gloop",
    name: "Old Gloop",
    level: "5",
    picture: "hollow",
    focus: "50% 45%",
    about:
      "A boss as big as a house, wearing a crown that isn't his. His landing sends out a shockwave.",
    advice: "jump as he lands, then hit him while he is flat.",
  },
  {
    id: "hollow",
    name: "Hollow guard",
    level: "6",
    picture: "hall",
    focus: "50% 60%",
    about: "Armour with nobody in it. It looks like a statue until you walk past.",
    advice: "watch the red shape on the floor, step out of it, then strike.",
  },
  {
    id: "mute",
    name: "Mute",
    level: "6",
    picture: "hall",
    focus: "15% 55%",
    about: "Throws bolts of silence from across the room and backs away when you come near.",
    advice: "use the pillars, then dash in and don't let go.",
  },
  {
    id: "captain",
    name: "Hollow captain",
    level: "7",
    picture: "edrane",
    focus: "85% 50%",
    about: "Guards the second stair. Swings wide up close, and charges when you run.",
    advice: "stay close, and dodge sideways when a long line appears.",
  },
  {
    id: "edrane",
    name: "Edrane the Unspoken",
    level: "9",
    picture: "edrane",
    focus: "50% 40%",
    about: "The knight under the bell. At half health the stones start to fall.",
    advice: "put a pillar between you when he charges. He hits it, and you get your chance.",
  },
];

export const PEOPLE = [
  {
    name: "Maela",
    role: "Guild master",
    about: "Signs you in, hands out quests and pretends she isn't worried about you.",
    picture: "guild",
    focus: "50% 70%",
  },
  {
    name: "Toma",
    role: "Merchant: horses",
    about: "Haggles for sport. He softens for people who ask the right questions.",
    picture: "stable",
    focus: "50% 50%",
  },
  {
    name: "Oren",
    role: "Lantern-keeper",
    about:
      "Half stone, all pride. Notice what is around him and be honest. Orders make him close up.",
    picture: "clearing",
    focus: "50% 50%",
  },
] as const;

export const ITEMS = [
  [
    "Glims",
    "The valley's coins. Quests and monsters pay them. Horses and better blades cost them.",
  ],
  [
    "Songstone",
    "Mined in the Hollow Quarry, and carried by the strongest enemies in the Silent Stair.",
  ],
  [
    "Your blade",
    "Every level makes each cut hit harder. Improve it from your guild card, up to level six.",
  ],
  ["Guild card", "Your name, rank, blade and best time. Show it off."],
] as const;

export const CONTROLS = [
  ["Move", "WASD", "Left thumb"],
  ["Look around", "Mouse. Hold Alt to free it", "Right thumb"],
  ["Attack", "Left click", "Sword button"],
  ["Skill", "E", "Small coloured button"],
  ["Ultimate", "Q, once it is charged", "Large coloured button"],
  ["Dash and sprint", "Shift or right click", "Double arrow button"],
  ["Jump", "Space", "Up arrow button"],
  ["Talk", "F", "Talk button"],
  ["Map", "M", "Tap the small map"],
  ["Call your horse", "Z", "Horse button"],
  ["Guild card", "C", "Card button"],
] as const;

const HAS_ACCOUNTS = Boolean(import.meta.env.VITE_SIGN_IN_WAYS);

export const NEXT: readonly { title: string; detail: string; isNow: boolean }[] = [
  {
    title: "The forest wakes up",
    detail:
      "Hares and rabbits that bolt when they hear you. Goblins with camps, plans and very bad manners. Slimes stop being your only problem.",
    isNow: true,
  },
  {
    title: "The guild's trial",
    detail:
      "Walk inside the hall and earn your card. Fight, ride and talk your way through a test, and the result decides the rank you start with.",
    isNow: false,
  },
  {
    title: "A second element",
    detail: "Improve the one you were born with, or learn another and mix the two.",
    isNow: false,
  },
  {
    title: "Your party",
    detail: "Give it a name, fill five places, and go down the stair together.",
    isNow: false,
  },
  {
    title: "The witch and the blacksmith",
    detail: "Potions with side effects, armour with a price, and a cart to carry it all home.",
    isNow: false,
  },
  ...(HAS_ACCOUNTS
    ? []
    : [
        {
          title: "One card, every device",
          detail: "Sign in, and start on your phone where you stopped on your computer.",
          isNow: false,
        },
      ]),
  {
    title: "Past the mountains",
    detail: "A second island, with new people to bring back and a boss no one beats alone.",
    isNow: false,
  },
];

export const QUESTIONS = [
  ["Is it free?", "Yes. There is nothing to buy."],
  [
    "Is there an app?",
    "Yes. Press Get the app at the top. It installs from this page, and you need an internet connection to play.",
  ],
  ["Can I play with friends?", "Not yet. Parties are on the list of what comes next."],
  ["Do I need a microphone?", "No. You can type everything you would say."],
  [
    "Where does my voice go?",
    "Your browser turns speech into text, and some browsers use their maker's servers for that. If yours can't, the game sends the recording to a speech service and doesn't keep it.",
  ],
  [
    "Is Oren a real person?",
    "No. He is a character. When live replies are switched on, an AI writes his lines, and otherwise he uses lines written in advance.",
  ],
  [
    "Will I lose my progress?",
    HAS_ACCOUNTS
      ? "Not if you sign in from the game's menu. Your adventure is then kept in your account. Without an account it stays in this browser, and clearing your browser data removes it."
      : "It is saved in this browser. Clearing your browser data removes it.",
  ],
] as const;

export const SUPPORT_URL = "https://buymeacoffee.com/sohom179g";
