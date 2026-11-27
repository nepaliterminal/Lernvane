import { makeStudyQuestion } from "./curriculum-question";
import type { StudyUnit } from "./units";

type Transfer = [
  prompt: string,
  correct: string,
  distractors: string[],
  explanation: string,
];
const math: Transfer[] = [
  [
    "A mix contains 12 g nuts and 18 g raisins. After adding 6 g nuts, how many grams of raisins must you add to restore the original ratio?",
    "9",
    ["6", "27"],
    "The new 18 g of nuts need 27 g raisins in total. Subtract the 18 g already present.",
  ],
  [
    "After a 20% discount and 10% tax a receipt reads $44. What was the original price?",
    "$50",
    ["$48.40", "$55"],
    "Each original dollar becomes $0.88. Divide 44 by 0.88; applying a second discount would move in the wrong direction.",
  ],
  [
    "Tank A starts with 5 L and gains 4 L/min. Tank B starts with 17 L and gains 2 L/min. When are the amounts equal?",
    "6 minutes",
    ["3 minutes", "12 minutes"],
    "A closes a 12-liter gap at 2 liters per minute. At 6 minutes both hold 29 liters.",
  ],
  [
    "An organizer pays $50 for a hall, earns $12 per ticket and pays $2 per ticket in fees. With a new $15 advertising bill, what is the fewest tickets needed for positive profit?",
    "7",
    ["6", "5"],
    "Fixed costs become $65. Six tickets contribute $60 after fees; seven contribute $70.",
  ],
  [
    "A solid is enlarged uniformly until its surface area is nine times as large. What happens to its volume?",
    "It becomes 27 times as large.",
    ["It becomes nine times as large.", "It becomes 81 times as large."],
    "Area scales by the square, so length scaled by three. Volume scales by the cube of three.",
  ],
  [
    "A sample retains 75% each day for two days. A student predicts a 50% loss. What fraction of the original mass was actually lost?",
    "7/16",
    ["1/2", "9/16"],
    "The retained fraction is 3/4 × 3/4 = 9/16. The lost share is the complement, 7/16.",
  ],
  [
    "A particle's position is t³. Which interval has the larger average velocity, [1,3] or [3,4]?",
    "[3,4], at 37 units per time",
    ["[1,3], because it lasts twice as long", "[1,3], at 26 units per time"],
    "Average velocity is 26/2 = 13 on the first interval and 37/1 = 37 on the second.",
  ],
];
const science: Transfer[] = [
  [
    "A basin gains 12 L of rain and loses 8 L to runoff, yet storage drops 1 L. If measurements are exact, what unmeasured flow would balance the record?",
    "5 L flowing out",
    ["5 L flowing in", "1 L flowing out"],
    "Measured flows predict a 4 L gain. Moving from +4 to −1 requires another 5 L loss.",
  ],
  [
    "Quadrats beside a footpath average four plants each. Beyond the path the plants look much denser. Which change best improves a whole-meadow estimate?",
    "Sample locations throughout the meadow.",
    [
      "Count the same path quadrats more carefully.",
      "Multiply the path mean by twice the meadow area.",
    ],
    "Better counting along the path cannot correct its selective location. Representative locations address that source of bias.",
  ],
  [
    "A cart moving forward has a 4 N forward push balanced by 4 N of friction. What will it do while these forces stay balanced?",
    "Continue at constant velocity.",
    ["Stop immediately.", "Accelerate because there is a forward push."],
    "The net force is zero, so velocity does not change. Zero acceleration can coexist with motion.",
  ],
  [
    "Two diploid populations each contain ten individuals. One has five AA and five aa. The other has ten Aa. How do their A frequencies compare?",
    "Both are 50%, with different genotype counts.",
    [
      "The all-Aa group has more A copies.",
      "The group containing AA has more A copies.",
    ],
    "Five AA individuals contribute ten A copies. Ten Aa individuals also contribute ten, out of twenty allele copies in each population.",
  ],
  [
    "A model begins with 9 A particles and 3 B particles. Each product needs 2 A and 1 B. What remains after the most products possible form?",
    "3 A and 0 B",
    ["1 A and 0 B", "0 A and 1 B"],
    "Three B particles allow three products. Those products consume six A particles, leaving three A.",
  ],
  [
    "Two carts have equal mass. One speeds from 1 to 3 m/s; the other from 3 to 5 m/s. Which gains more kinetic energy?",
    "The second gains twice as much.",
    [
      "They gain equally because both gain 2 m/s.",
      "The first gains twice as much.",
    ],
    "With equal masses compare changes in speed squared: 9−1 = 8 versus 25−9 = 16.",
  ],
  [
    "A bus carries 10 riders for 2 km, then 30 riders for 1 km. At 900 g per vehicle-km, what is the trip average in grams per passenger-km?",
    "54",
    ["45", "90"],
    "The trip emits 2700 g and provides 10×2 + 30×1 = 50 passenger-km. Divide 2700 by 50.",
  ],
];

export function challengeTransfer(unit: StudyUnit): StudyUnit {
  if (!unit.challenge || unit.subject === "ELA") return unit;
  const [prompt, correct, distractors, explanation] = (
    unit.subject === "Math" ? math : science
  )[unit.grade - 6];
  return {
    ...unit,
    followUp: makeStudyQuestion(
      unit.id,
      unit.title,
      4,
      prompt,
      correct,
      distractors,
      explanation,
    ),
  };
}
