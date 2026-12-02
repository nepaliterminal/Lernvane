import { handlePacketUpload } from "../server/packet-transfer.js";
export default { fetch: (request) => handlePacketUpload(request) };
