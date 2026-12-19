/**
 * Safety net (#17): helplines bundled in the app so they show with no connection.
 * Only Tele-MANAS until more numbers are approved (PLAN.md §8). The psychologist's safety-plan text is still awaited.
 */
export type Helpline = { name: string; number: string; tel: string; about: string };

export const helplines: Helpline[] = [
  { name: "Tele-MANAS", number: "14416", tel: "tel:14416", about: "Free, all day and night, in many Indian languages including Malayalam. From the Government of India." },
];

export const safetyNet = {
  title: "Safety net",
  intro: "If things feel too heavy, you do not have to carry them alone. Talking to someone can help, right now.",
  emergency: "If you are in danger right now, call 112.",
  comingSoon: "Soon you can also keep the names and numbers of people you trust here, and your own plan for hard moments.",
};

/**
 * Grounding, 5-4-3-2-1 (requirements SF-1, MUST). Wording drafted from the psychologist's description;
 * needs their approval like the rest of the safety net. Nothing is saved: it is only a guide.
 */
export const grounding = {
  open: "Try 5-4-3-2-1 grounding",
  title: "5-4-3-2-1",
  intro: "This brings you back to right here, right now. Go slowly. There is no wrong answer.",
  steps: [
    { n: 5, sense: "see", text: "Look around. Name 5 things you can see." },
    { n: 4, sense: "hear", text: "Listen. Name 4 sounds you can hear." },
    { n: 3, sense: "touch", text: "Name 3 things you can touch or feel, like your feet on the floor." },
    { n: 2, sense: "smell", text: "Name 2 things you can smell. If nothing, think of 2 smells you like." },
    { n: 1, sense: "taste", text: "Name 1 thing you can taste, or take a sip of water." },
  ],
  done: "Well done. Take one slow breath out. You can do this again any time.",
  next: "Next",
  again: "Start again",
  close: "Close",
};
