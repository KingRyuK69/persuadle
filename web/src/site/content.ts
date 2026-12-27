export interface Stop {
  /** Position on the map picture, from 0 to 1. */
  onMap: { left: number; top: number };
  id: string;
  name: string;
  story: string;
  activity: string;
}

export const STOPS: readonly Stop[] = [
  {
    id: "town",
    onMap: { left: 0.5, top: 0.767 },
    name: "Lanternrest",
    story:
      "The last town with its lamps still lit. Maela runs the Guild of Speakers from the big hall on the square, and she has more trouble than Speakers.",
    activity: "Sign the guild book, and haggle for a horse.",
  },
  {
    id: "quarry",
    onMap: { left: 0.26, top: 0.607 },
    name: "Hollow Quarry",
    story:
      "Songstone grows here. Hold a piece to your ear and you can still hear the voices the Hush took.",
    activity: "Mine songstone and make your blade stronger.",
  },
  {
    id: "run",
    onMap: { left: 0.557, top: 0.667 },
    name: "The Lantern Run",
    story:
      "Guild riders once carried light to every village before dark. Eleven golden rings mark the road they took.",
    activity: "Ride it in under thirty seconds, then beat your own time.",
  },
  {
    id: "hollow",
    onMap: { left: 0.733, top: 0.327 },
    name: "Gloop's Hollow",
    story:
      "Old Gloop swallowed the valley's last barrel of lantern oil, and then a crown. Nobody has asked him nicely for either.",
    activity: "Beat the first boss, and mind the landing.",
  },
  {
    id: "clearing",
    onMap: { left: 0.5, top: 0.487 },
    name: "The Silent Clearing",
    story:
      "Oren lit every lantern on this road until the Hush turned him half to stone. No sword can help him.",
    activity: "Talk to him, out loud or by typing. He answers what you really say.",
  },
];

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

export const INSTALL = [
  ["iPhone and iPad", "Open this page in Safari, tap Share, then Add to Home Screen."],
  ["Android", "Open this page in Chrome, tap the menu, then Add to Home screen."],
  [
    "Windows and Mac",
    "In Chrome or Edge, click the install icon in the address bar. In Safari on a Mac, choose File, then Add to Dock.",
  ],
] as const;

export const GUILD_LIFE = [
  {
    title: "Sign the book",
    detail:
      "Maela puts you down as rank F and hands you a guild card. It talks, and so does she, usually when you are busy.",
    isPlayable: true,
  },
  {
    title: "Take contracts",
    detail:
      "Mine songstone, ride the old lantern road, clear the farmland. Every job raises your rank, from F up to S.",
    isPlayable: true,
  },
  {
    title: "Face a boss",
    detail:
      "A crowned king holds the hollow, and the ground shakes where he lands. Learn his leaps before you swing.",
    isPlayable: true,
  },
  {
    title: "Form a party",
    detail: "Name a party of up to five, and call your friends in when a quest goes wrong.",
    isPlayable: false,
  },
  {
    title: "Raid a dungeon",
    detail:
      "Three floors under the Silent Stair. The statues move when you come close, and a knight waits at the bottom.",
    isPlayable: true,
  },
] as const;

const HAS_ACCOUNTS = Boolean(import.meta.env.VITE_SIGN_IN_WAYS);

export const NEXT = [
  ...(HAS_ACCOUNTS ? [] : [["Accounts", "Keep your card and progress on every device."] as const]),
  ["Classes, weapons and armour", "Fight as a mage, a healer, a guardian or a thief."],
  ["A plot of your own", "Mine, build and invite people over."],
  ["The second island", "New people to bring back, and bosses for a team."],
] as const;

export const QUESTIONS = [
  ["Is it free?", "Yes. There is nothing to buy."],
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

export const SUPPORT_URL: string | undefined = import.meta.env.VITE_SUPPORT_URL || undefined;
