import { handlePacketTransfer } from "../server/packet-transfer.js";
export default { fetch: (request) => handlePacketTransfer(request) };
