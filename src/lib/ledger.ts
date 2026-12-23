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
  { earnedEuros: 0, href: "https://whoami.games", name: "whoami.games" },
];

export const earnedEuros = projects.reduce(
  (total, project) => total + project.earnedEuros,
  0,
);

export function formatEuros(amount: number) {
  return `€${amount.toLocaleString("en-US")}`;
}
