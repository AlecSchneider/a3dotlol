type Project = {
  earnedEuros: number;
  href?: string;
  name: string;
  note?: string;
};

export const goalEuros = 100_000;

// Published by hand. The ruler and the ledger both read these values, so the
// marker can never disagree with the rows.
export const projects: Project[] = [
  { earnedEuros: 0, name: "a3.lol", note: "this website, you are here" },
  {
    earnedEuros: 0,
    href: "https://whoami.games",
    name: "whoami.games",
    note: "daily game: identify a mystery person or character with yes/no questions",
  },
];

// Apps without a ledger row. The home page and its structured data both read
// this list, so search engines never see an app that visitors cannot.
export const otherApps = [
  {
    description:
      "Turns a festival lineup poster into an Apple Music or Spotify playlist. Coming to iPhone.",
    href: "https://www.festival2playlist.com/",
    name: "Festival2Playlist",
  },
  {
    description:
      "iPhone music trivia with friends: guess the artist, title, year or decade.",
    href: "https://songguessr-theta.vercel.app/",
    name: "SongGuessr",
  },
  {
    description: "AI pick-up line and chat reply generator.",
    href: "https://www.chad-gpt.ai/",
    name: "ChadGPT",
  },
];

export const earnedEuros = projects.reduce(
  (total, project) => total + project.earnedEuros,
  0,
);

export function formatEuros(amount: number) {
  return `€${amount.toLocaleString("en-US")}`;
}
