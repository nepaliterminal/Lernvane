import { challengeTransfer } from "./challenge-transfers";
import { mathUnits } from "./math-units";
import { scienceUnits } from "./science-units";
import { elaUnits } from "./ela-units";
import type { Question } from "../model";

type PracticeQuestion = [prompt: string, choices: string[], answer: number, explanation: string];

export type StudyUnit = {
  id: string;
  grade: number;
  challenge?: boolean;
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
    id: "grade-5-fraction-wholes", grade: 5, subject: "Math", challenge: true,
    title: "Fractions when the whole changes",
    lesson: "Write what each fraction is a fraction of. For tricky problems, draw a bar or try a starting amount that divides evenly. Before calculating, predict whether your result should be larger or smaller.",
    exampleTitle: "Half of what?",
    example: "A pitcher is 3/4 full. You pour out half of the juice. Picture a pitcher that holds 8 cups. It contains 6 cups, and you pour out 3. The 3 cups left fill 3/8 of the pitcher. Subtracting 1/2 from 3/4 would mean pouring out half of the entire pitcher's capacity.",
  }, [
    ["A tank is 2/3 full. You use 1/4 of the water in it. What fraction of the tank is still full?", ["5/12", "1/2", "1/6"], 1, "Imagine a 12-liter tank. It held 8 liters. You used 2 and kept 6. The tempting 1/6 describes the water used."],
    ["Lina reads 1/3 of a book on Monday and half of the remaining pages on Tuesday. Leo adds 1/3 + 1/2. Which correction fits?", ["Add the denominators too.", "Count Tuesday as half of the whole book.", "Count Tuesday as half of 2/3, then add Monday."], 2, "In a 90-page book, Monday accounts for 30 pages. Tuesday accounts for 30 of the 60 left. Lina has read 60/90."],
    ["One ribbon is 2/3 meter long. Another is 3/4 as long as the first. Before multiplying, which must be true?", ["The second is shorter than 2/3 meter.", "The second is exactly 3/4 meter.", "The second is longer because 3/4 exceeds 2/3."], 0, "Three quarters tells how much of the first ribbon to take. Taking less than a whole copy makes a shorter ribbon."],
    ["After spending 1/4 of her tokens, Mei has 18 left. How many did she start with?", ["22", "24", "72"], 1, "Draw four equal boxes. The three unspent boxes hold 18, so each holds 6. All four hold 24."],
  ], ["A bag holds red and blue tiles. Half are red. You remove half the red tiles. What fraction of the tiles still in the bag are red?", ["1/4", "1/2", "1/3"], 2, "Try 8 tiles: 4 red and 4 blue. Remove 2 red. Of the 6 tiles left, 2 are red. The denominator changed too."]),
  unit({
    id: "grade-5-evidence-limits", grade: 5, subject: "ELA", challenge: true,
    title: "Catch the claim that goes too far",
    lesson: "Underline the strongest word in a claim. Words like every, only, and caused require stronger evidence than some, during, or may. Ask whether a different explanation could fit the same details.",
    exampleTitle: "Read the two accounts",
    example: "School paper: On Monday, 12 students biked to school. New bike racks opened Tuesday. On Friday, 21 students biked. A student wrote, “The racks persuaded nine students to switch.” Crossing guard: “Monday was rainy. Friday was sunny. I counted bikes but did not ask anyone why they rode.” A careful reader can verify the increase and still question its cause.",
  }, [
    ["Which revision preserves the most information both accounts allow?", ["Nine students switched because of sunshine.", "After the racks opened, Friday’s count exceeded Monday’s by nine.", "The same twelve students rode both days."], 1, "The dates and counts support the timing and difference. Neither account identifies individual riders or their reasons."],
    ["Which detail most weakens the claim that the racks alone caused the rise?", ["The paper used numbers.", "The guard counted bikes.", "The weather also changed between the two days."], 2, "The weather provides another possible explanation. It does not establish which explanation is correct."],
    ["Which follow-up would best test why students switched?", ["Ask riders who changed how they traveled what influenced them.", "Recalculate 21 minus 12.", "Count the spaces in the new rack."], 0, "Interviews address the missing reason. Rechecking the subtraction confirms only the size of the change."],
    ["One Friday rider says the rack helped her decide. Which claim does this support?", ["The rack persuaded all nine additional riders.", "At least one rider says the rack influenced her choice.", "Rain had no effect on anyone."], 1, "One account supports a claim about that rider. It cannot explain the choices of everyone else."],
  ], ["Book loans rose the week a library added a display and extended its hours. Which headline stays closest to the evidence?", ["Display Doubles Every Reader’s Visits", "Longer Hours Sole Reason for Rise", "Loans Rise During Week of Two Library Changes"], 2, "The records establish timing. They do not separate the effects of the two changes or track every reader."]),
  unit({
    id: "grade-5-investigation-detective", grade: 5, subject: "Science", challenge: true,
    title: "Find the hidden flaw in an experiment",
    lesson: "Name what changed on purpose, what was measured, and what else could have affected that measurement. Compare trials where only the factor you want to test changes. Use repeated measurements to check whether a pattern holds.",
    exampleTitle: "Two puddles, two changes",
    example: "A class puts 100 mL of water in a wide dish by a sunny window and 100 mL in a narrow cup in the shade. After a day, the dish has 65 mL left and the cup has 90 mL. The dish lost 35 mL and the cup lost 10 mL. Both the light exposure and the exposed water surface changed, so the class cannot tell which factor explains the difference.",
  }, [
    ["Which pair best tests the effect of exposed surface area?", ["Identical cups, one sunny and one shaded", "Wide dish in sun and narrow cup in shade", "Wide and narrow containers of the same material side by side, each starting with 100 mL"], 2, "Keep location, material, starting amount and time alike. Change the exposed area."],
    ["A wide dish starts with 120 mL and ends with 85 mL. A narrow cup starts with 90 mL and ends with 60 mL. Which lost more?", ["The dish, by 5 mL", "The cup, by 25 mL", "The dish, by 35 mL more"], 0, "Compare losses, not final levels. The dish lost 35 mL and the cup lost 30 mL."],
    ["In three matched trials the wide dishes lose 18, 20 and 19 mL. Narrow cups lose 10, 12 and 11 mL. Which conclusion fits?", ["Wide dishes always lose exactly twice as much.", "Wider surfaces lost more water in these trials.", "Every wide dish loses exactly 19 mL."], 1, "The direction repeats each time, but the amounts vary. The results support a pattern under the tested conditions."],
    ["A student spills water from one dish before its final measurement. What should the team do?", ["Count the spill as evaporation.", "Replace its result with the average.", "Record the spill and repeat that trial."], 2, "Spilling also lowers the level. A fresh trial measures the intended change without guessing the missing result."],
  ], ["A class tests whether stirring speeds dissolving. It stirs sugar in warm water and leaves sugar still in cold water. What change would isolate stirring?", ["Use equal sugar and equal water at the same temperature; stir just one.", "Use more sugar in the cold cup.", "Repeat the original setup five times."], 0, "Repeating a comparison with two changing factors keeps the ambiguity. Match temperature and amounts so stirring is the planned difference."]),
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
  unit({
  "id": "grade-5-comparing-decimals",
  "grade": 5,
  "subject": "Math",
  "title": "Comparing decimals",
  "lesson": "Line up the decimal points. Compare digits from left to right until two digits differ. Zeros after the last decimal digit do not change the value.",
  "exampleTitle": "Worked example",
  "example": "At a track meet, 4.08 seconds is shorter than 4.8 seconds. Write 4.80 above 4.08. The first difference is in the tenths place."
}, [
    ["Which is greater?",["0.72","0.702","0.072"],0,"Seven tenths match, then two hundredths beats zero hundredths."],
    ["Which equals 6.3?",["6.03","6.30","0.63"],1,"Both numbers have six ones and three tenths."],
    ["Which length is shortest?",["2.15 m","2.105 m","2.015 m"],2,"Only 2.015 has zero tenths."]
  ], ["Which number falls between 1.4 and 1.5?",["1.04","1.45","1.54"],1,"Compare 1.40, 1.45 and 1.50."]),
  unit({
  "id": "grade-5-volume-with-unit-cubes",
  "grade": 5,
  "subject": "Math",
  "title": "Volume with unit cubes",
  "lesson": "Volume measures the space a solid occupies. In a rectangular prism, count cubes in one layer by multiplying length by width. Multiply by the number of layers.",
  "exampleTitle": "Worked example",
  "example": "A box is 4 cubes long and 3 wide. Each layer holds 12 cubes. Two layers hold 24 unit cubes."
}, [
    ["How many cubes fill a 5 by 2 layer?",["7","10","12"],1,"Five rows of two hold ten cubes."],
    ["Three layers each hold 8 cubes. What is the volume?",["11 cubic units","5 cubic units","24 cubic units"],2,"Three groups of eight make 24."],
    ["A box measures 2 cm by 3 cm by 5 cm. Which unit describes its volume?",["Cubic centimeters","Square centimeters","Centimeters"],0,"Each filling cube measures one centimeter along all three edges."]
  ], ["A prism holds 36 cubes in equal layers of 9. How many layers?",["9","27","4"],2,"Divide 36 by 9 to count layers."]),
  unit({
  "id": "grade-5-plotting-ordered-pairs",
  "grade": 5,
  "subject": "Math",
  "title": "Plotting ordered pairs",
  "lesson": "An ordered pair gives a location on a grid. Start at the origin. In the first quadrant move right by the first number, then up by the second.",
  "exampleTitle": "Worked example",
  "example": "A map marks the library at (3, 5). From the origin, walk three blocks east and five north."
}, [
    ["Which point is 4 right and 2 up?",["(2, 4)","(4, 4)","(4, 2)"],2,"Horizontal movement comes first."],
    ["From (2, 3), move two squares right. Where are you?",["(4, 3)","(2, 5)","(3, 2)"],0,"Only the horizontal coordinate increases."],
    ["Which point is on the vertical axis?",["(6, 0)","(0, 6)","(6, 6)"],1,"A point on that axis has zero horizontal distance from the origin."]
  ], ["A tree at (5, 1) is directly below a kite three squares higher. Locate the kite.",["(5, 4)","(8, 1)","(2, 1)"],0,"Keep the first coordinate and add three to the second."]),
  unit({
  "id": "grade-5-inferring-a-theme",
  "grade": 5,
  "subject": "ELA",
  "title": "Inferring a theme",
  "lesson": "A theme is an idea a story develops about life. Look for a problem, the choice a character makes, and what changes afterward.",
  "exampleTitle": "Read the passage",
  "example": "Nia hid her cracked clay bowl before the art show. Ben asked how she had made its twisting handle. Nia showed him the crack and how she would fix it. Soon others brought their unfinished work to her table."
}, [
    ["Why does Nia hide the bowl at first?",["She feels uneasy showing a flaw.","She dislikes Ben.","She has lost the handle."],0,"She hides the bowl immediately after noticing the crack."],
    ["Which event changes the direction of the story?",["The show ends.","Ben asks about the handle.","Nia buys clay."],1,"His interest gives Nia a reason to share her work."],
    ["Which theme fits the ending?",["Perfect work always wins.","Artists should work alone.","Showing imperfect work can help people learn together."],2,"Others share unfinished pieces after Nia shares hers."]
  ], ["Which new ending would reinforce the same theme?",["Nia takes home a cash prize.","Two classmates trade repair ideas.","The school closes early."],1,"Trading ideas shows how sharing unfinished work supports learning."]),
  unit({
  "id": "grade-5-finding-the-main-idea",
  "grade": 5,
  "subject": "ELA",
  "title": "Finding the main idea",
  "lesson": "Look for the idea that explains most of a paragraph. Test it against the details. A good summary states that idea and includes only the details needed to explain it.",
  "exampleTitle": "Read the passage",
  "example": "A school painted its roof white. The pale surface reflected more sunlight. On sunny afternoons, the rooms upstairs stayed cooler, and the fans ran for fewer hours."
}, [
    ["What is the paragraph mainly explaining?",["How schools buy fans","How a roof change cooled a school","How painters mix white paint"],1,"The details trace the effects of changing the roof."],
    ["Which detail explains why the rooms cooled?",["The school had stairs.","Fans were upstairs.","The roof reflected more sunlight."],2,"Reflected sunlight carries energy away from the roof."],
    ["Which detail could be removed from a short summary?",["The cooling was noticed in the afternoon.","The roof reflected sunlight.","Painting the roof helped cool the rooms."],0,"The time of day is less central than the change and its effect."]
  ], ["A paragraph describes roots holding soil on slopes and stream banks. Which main idea fits both?",["All roots grow in streams.","Slopes are always wet.","Roots help keep soil in place."],2,"Both examples describe roots preventing soil from moving."]),
  unit({
  "id": "grade-5-using-context-clues",
  "grade": 5,
  "subject": "ELA",
  "title": "Using context clues",
  "lesson": "Nearby words can suggest what an unfamiliar word means. Look for a contrast, an example, or a result. Substitute your meaning and reread the sentence.",
  "exampleTitle": "Read the passage",
  "example": "The trail was usually bustling with hikers. Today it was deserted, and Jo heard only her own footsteps. The contrast suggests bustling means busy."
}, [
    ["Which clue helps explain deserted?",["The name Jo","The word trail","Only her own footsteps"],2,"The sound of only one walker suggests the trail is empty."],
    ["The fragile shell cracked under a light touch. What does fragile mean?",["Easy to break","Heavy","Colorful"],0,"A light touch was enough to crack it."],
    ["Unlike her timid puppy, Rae’s older dog greeted every visitor. What does timid suggest?",["Sleepy","Shy","Hungry"],1,"The outgoing older dog provides a contrast."]
  ], ["The soil was saturated. Water pooled on top because no more could soak in. What does saturated mean here?",["Full of water","Frozen solid","Freshly dug"],0,"The soil could absorb no more water."]),
  unit({
  "id": "grade-5-following-energy-through-a-food-web",
  "grade": 5,
  "subject": "Science",
  "title": "Following energy through a food web",
  "lesson": "Plants use energy from sunlight to make sugars. Animals obtain energy from food. An arrow in a food web points from the food to the organism that receives its energy.",
  "exampleTitle": "Worked example",
  "example": "Sunlight reaches grass. A grasshopper eats the grass, and a robin eats the grasshopper. Energy moves through all three living things."
}, [
    ["What supplies the initial energy in this example?",["Sunlight","Soil grains","The robin"],0,"Grass captures energy from sunlight."],
    ["Which arrow shows energy reaching the robin?",["Robin → grasshopper","Grasshopper → robin","Grass → sunlight"],1,"The robin gets energy by eating the grasshopper."],
    ["Which organism makes sugars using light?",["Robin","Grasshopper","Grass"],2,"Grass uses sunlight, water and carbon dioxide to make sugars."]
  ], ["A mouse eats seeds and an owl eats the mouse. How does energy from seeds reach the owl?",["Directly from the moon","Through the mouse","Through the wind"],1,"The mouse takes in energy from seeds and passes some on when eaten."]),
  unit({
  "id": "grade-5-how-water-changes-and-moves",
  "grade": 5,
  "subject": "Science",
  "title": "How water changes and moves",
  "lesson": "Liquid water can evaporate into invisible water vapor. Cooling vapor can condense into droplets. Water falls from clouds as precipitation and collects or flows downhill.",
  "exampleTitle": "Worked example",
  "example": "After a shower, water droplets appear on a cool mirror. Water vapor in the air cools near the glass and condenses."
}, [
    ["A puddle shrinks on a dry sunny day. Which change explains this?",["Condensation","Evaporation","Freezing"],1,"Liquid water can enter the air as vapor."],
    ["What forms when water vapor condenses?",["More vapor","Dry air only","Liquid droplets"],2,"Condensation changes a gas into a liquid."],
    ["Which event is precipitation?",["Snow falling from a cloud","A puddle warming","Water flowing in a creek"],0,"Snow and rain both carry water from clouds to the ground."]
  ], ["Drops appear outside a sealed cold bottle. Where did the water come from?",["Liquid passing through the bottle","New water created by cold plastic","Water vapor in the surrounding air"],2,"Vapor condenses on the cold surface."]),
  unit({
  "id": "grade-5-explaining-day-and-night",
  "grade": 5,
  "subject": "Science",
  "title": "Explaining day and night",
  "lesson": "Earth rotates around an imaginary line through its poles. The side facing the Sun has daylight. As Earth turns, each place moves into and out of sunlight.",
  "exampleTitle": "Worked example",
  "example": "Shine a lamp on a globe marked with a sticker. Turn the globe slowly. The sticker moves into shadow even though the lamp stays still."
}, [
    ["Which movement causes the daily pattern of light and dark?",["The Moon rotating","The Sun circling Earth daily","Earth rotating"],2,"Earth turns different places toward the Sun."],
    ["In the model, what does the lamp represent?",["The Sun","The Moon","Earth’s axis"],0,"The lamp supplies the light that illuminates one side."],
    ["About how long does Earth take to turn once?",["One month","24 hours","One year"],1,"One full rotation takes about a day."]
  ], ["The sticker moves from shadow into the lit half. What event does this model?",["Sunrise","Sunset","Midnight"],0,"Light begins to reach the sticker as its location turns toward the lamp."]),
  ...mathUnits.map(challengeTransfer), ...elaUnits, ...scienceUnits.map(challengeTransfer),
];

export function findStudyUnit(id?: string) {
  return studyUnits.find((item) => item.id === id);
}
