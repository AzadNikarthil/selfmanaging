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
