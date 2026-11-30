import { useState } from "react";
import { markWelcomed } from "../model/auth";
import { Btn, Sheet } from "./kit";

interface Step {
  title: string;
  lines: string[];
}

const HELLO: Step = {
  title: "Welcome to Clumbo DnD",
  lines: ["Your sheets, dice and campaigns live here.", "This quick tour shows the main parts."],
};

const DM: Step[] = [
  {
    title: "Run your campaign",
    lines: ["Open your campaign from the home page.", "It takes you straight to the DM page."],
  },
  {
    title: "Watch the party",
    lines: ["Running the game shows every character at a glance.", "Party lookup searches all sheets for any stat."],
  },
  {
    title: "Build encounters",
    lines: ["Add monsters, rename them and set their loot.", "Start one and players see it on their sheets."],
  },
  {
    title: "Campaign settings",
    lines: ["Add characters and pick who plays each one.", "Turn on expansions and spell effects there too."],
  },
];

const PLAYER: Step[] = [
  {
    title: "Your character",
    lines: ["Open your character from the home page.", "Tap any ability, skill or attack to roll it."],
  },
  {
    title: "Track the game",
    lines: ["Hit points, spell slots and items update as you play.", "Tap Undo on any notice to take it back."],
  },
  {
    title: "Find anything",
    lines: ["Search on your sheet finds any stat or feature.", "Tap an underlined word to learn what it means."],
  },
  {
    title: "Fights",
    lines: ["A banner appears on your sheet when a fight starts.", "Open it to see the enemies and take loot."],
  },
];

const BYE: Step = {
  title: "Make it yours",
  lines: ["Settings changes dice, text size and theme.", "Have fun at the table!"],
};

export function tourSteps(dm: boolean, player: boolean): Step[] {
  return [HELLO, ...(dm ? DM : []), ...(player ? PLAYER : []), BYE];
}

// Shows once per account, the first time it has a campaign or character.
export function Welcome({ dm, player }: { dm: boolean; player: boolean }) {
  const steps = tourSteps(dm, player);
  const [i, setI] = useState(0);
  const step = steps[i]!;
  const last = i === steps.length - 1;
  const done = () => void markWelcomed();
  return (
    <Sheet
      open
      onClose={done}
      title={step.title}
      right={
        <button type="button" onClick={done} className="text-[12px] text-muted hover:text-fg">
          Skip
        </button>
      }
    >
      <div className="flex min-h-[96px] flex-col gap-2">
        {step.lines.map((l) => (
          <p key={l} className="text-[14px] leading-relaxed">
            {l}
          </p>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${i + 1} of ${steps.length}`}>
          {steps.map((s, n) => (
            <span key={s.title} className={`size-1.5 rounded-full ${n === i ? "bg-accent" : "bg-line"}`} />
          ))}
        </div>
        {i > 0 && (
          <Btn variant="ghost" onClick={() => setI(i - 1)}>
            Back
          </Btn>
        )}
        <Btn variant="accent" onClick={last ? done : () => setI(i + 1)}>
          {last ? "Start playing" : "Next"}
        </Btn>
      </div>
    </Sheet>
  );
}
