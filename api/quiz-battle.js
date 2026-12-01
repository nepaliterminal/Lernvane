import { handleQuizBattle } from "../server/quiz-battle.js";
export default { fetch: (request) => handleQuizBattle(request) };
