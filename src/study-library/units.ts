import type { Question } from "../model";

type PracticeQuestion = [prompt: string, choices: string[], answer: number, explanation: string];

export type StudyUnit = {
  id: string;
  grade: number;
  subject: "Math" | "ELA" | "Science";
  title: string;
  lesson: string;
  exampleTitle: string;
  example: string;
  questions: Question[];
  followUp: Question;
};

function unit(
  lesson: Omit<StudyUnit, "questions" | "followUp">,
  practice: PracticeQuestion[],
  followUp: PracticeQuestion,
): StudyUnit {
  const question = ([prompt, options, answer, explanation]: PracticeQuestion, index: number) => ({
    id: lesson.id + "-" + index,
    topic: lesson.title,
    prompt,
    options,
    answer,
    explanation,
  });
  return { ...lesson, questions: practice.map(question), followUp: question(followUp, practice.length) };
}

export const studyUnits = [
  unit({
    id: "grade-5-fractions",
    grade: 5,
    subject: "Math",
    title: "Adding fractions",
    lesson: "The denominator tells you the size of the pieces. To add fractions with different denominators, rewrite them as equal-sized pieces. Multiply the top and bottom by the same number to make an equivalent fraction. Then add the numerators and keep the common denominator.",
    exampleTitle: "Worked example",
    example: "Add 1/2 + 1/4. One half equals two fourths, so the sum is 2/4 + 1/4 = 3/4. The pieces are still fourths after you combine them.",
  }, [
    ["Which fraction equals 1/2?", ["1/4", "2/4", "3/4", "2/3"], 1, "Multiply both 1 and 2 by 2 to get 2/4."],
    ["What is 1/3 + 1/6?", ["2/9", "1/9", "1/3", "1/2"], 3, "One third is two sixths. Add 2/6 + 1/6 to get 3/6, or 1/2."],
    ["Which denominator works for adding 1/4 and 1/6?", ["10", "8", "12", "6"], 2, "Both 4 and 6 divide evenly into 12."],
    ["What is 2/5 + 1/10?", ["1/2", "3/15", "3/10", "2/10"], 0, "Two fifths is four tenths. Add one tenth to make 5/10, or 1/2."],
    ["Mia walks 1/2 mile before breakfast and 3/8 mile after. How far does she walk?", ["4/10 mile", "3/8 mile", "5/8 mile", "7/8 mile"], 3, "One half equals four eighths. Add 4/8 and 3/8 to get 7/8."],
  ], ["Try again with new numbers. What is 1/4 + 3/8?", ["4/12", "5/8", "4/8", "3/4"], 1, "Rewrite 1/4 as 2/8. Then add 2/8 + 3/8 to get 5/8."]),
  unit({
    id: "grade-5-text-evidence",
    grade: 5,
    subject: "ELA",
    title: "Finding evidence in a passage",
    lesson: "A claim says what you think the text shows. Evidence is a specific detail that supports that claim. Choose the strongest detail, then explain how it supports your idea. A detail can be true and still offer weak support for your claim.",
    exampleTitle: "Read the passage",
    example: "Before recess, Avery noticed that the bean plants in the class garden were drooping. She filled a watering can, watered each plant, and asked a classmate to help make a watering schedule. By Friday the leaves were standing upright again. Avery pinned the schedule beside the classroom door.",
  }, [
    ["Which detail best shows that Avery acts when she notices a problem?", ["Recess was coming.", "The garden had bean plants.", "She filled a watering can and watered each plant.", "The classroom had a door."], 2, "Watering the plants is a direct action Avery takes after noticing they are drooping."],
    ["Which detail best supports the claim that Avery plans ahead?", ["She helped make a watering schedule.", "The leaves were upright by Friday.", "The plants were beans.", "She noticed the plants before recess."], 0, "A schedule helps the class remember to water the plants in the future."],
    ["What evidence suggests that the plants recovered?", ["A classmate helped.", "The watering can was full.", "The schedule was beside the door.", "By Friday the leaves were upright again."], 3, "The change from drooping to standing upright shows improvement."],
    ["Why does pinning the schedule beside the classroom door support the idea that Avery wants others to help?", ["It kept the paper dry.", "Classmates can see when it is their turn to water.", "The classroom door caused the plants to recover.", "Avery wanted to leave before recess."], 1, "Putting the schedule where classmates can see it makes the plan easier to share."],
    ["Which claim can the passage support?", ["Avery has grown beans for years.", "Bean plants only need water on Fridays.", "Avery takes responsibility for the class garden.", "The class stopped going to recess."], 2, "Avery notices a problem, waters the plants, and helps set up a routine."],
  ], ["Sam taped a sign saying “Please close the gate” beside the garden after rabbits ate the lettuce. What best supports the claim that Sam is trying to prevent more damage?", ["Sam posted a reminder to close the gate.", "The garden contained lettuce.", "There were rabbits nearby.", "The passage names Sam."], 0, "The reminder is an action that could keep rabbits out and prevent more damage."]),
  unit({
    id: "grade-5-matter",
    grade: 5,
    subject: "Science",
    title: "Properties of matter",
    lesson: "Matter has mass and takes up space. A property is something you can observe or measure, such as color, shape, or mass. Solids keep their shape, liquids flow and take the shape of their container, and gases spread out to fill the space available.",
    exampleTitle: "Worked example",
    example: "An ice cube melts into liquid water. The ice keeps its shape on a plate, while the melted water spreads out. Its state changed, but the substance is still water.",
  }, [
    ["Which property would you measure with a balance?", ["Color", "Mass", "Shape", "State"], 1, "A balance measures mass."],
    ["Which applies to liquid water poured into a bowl?", ["It keeps the shape of its old container.", "It stops taking up space.", "It takes the shape of the bowl.", "It becomes a gas immediately."], 2, "Liquids flow and take the shape of the container that holds them."],
    ["Why does a balloon get larger when you blow air into it?", ["Air has no mass.", "Air becomes a solid.", "The balloon makes more air.", "Air takes up space inside it."], 3, "Air is a gas. The added air occupies space inside the balloon."],
    ["What happened to an ice cube that melted?", ["It changed from solid water to liquid water.", "It became a different substance.", "It stopped being matter.", "It changed from a gas to a solid."], 0, "Melting is a change from solid to liquid. The substance remains water."],
    ["Which observation shows that a material is solid at room temperature?", ["It flows across a tray.", "It keeps its own shape when moved.", "It fills the whole room.", "It spreads to fit any container."], 1, "A solid keeps its shape when moved to a different container."],
  ], ["You pour juice from a tall glass into a shallow dish without spilling any. Which property changes?", ["Its mass", "The substance it is made of", "Its shape", "Whether it is matter"], 2, "The liquid fits its new container, so its shape changes while its mass stays the same."]),
];

export function findStudyUnit(id?: string) {
  return studyUnits.find((item) => item.id === id);
}
