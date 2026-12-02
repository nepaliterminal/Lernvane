import { handleClassPacing } from "../server/class-pacing.js";
import {
  handlePacketTransfer,
  handlePacketUpload,
} from "../server/packet-transfer.js";
import { handleQuizBattle } from "../server/quiz-battle.js";
import { privateHeaders } from "../server/security.js";
import { handleStudyGroups } from "../server/study-groups.js";
import { handleUsage } from "../server/usage.js";

// One Vercel function for these exact paths, preserving the Hobby function budget.
const routes = new Map([
  ["/api/class-pacing", handleClassPacing],
  ["/api/packet-transfer", handlePacketTransfer],
  ["/api/packet-upload", handlePacketUpload],
  ["/api/quiz-battle", handleQuizBattle],
  ["/api/study-groups", handleStudyGroups],
  ["/api/usage", handleUsage],
]);

export default {
  fetch(request) {
    const handle = routes.get(new URL(request.url).pathname);
    return handle
      ? handle(request)
      : new Response("Not found.", { status: 404, headers: privateHeaders() });
  },
};
