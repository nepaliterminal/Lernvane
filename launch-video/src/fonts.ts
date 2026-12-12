import { loadFont as loadDmSans } from "@remotion/google-fonts/DMSans";
import { loadFont as loadLora } from "@remotion/google-fonts/Lora";

export const sans = loadDmSans("normal", {
  weights: ["400", "500", "700"],
  subsets: ["latin"],
}).fontFamily;

export const serif = loadLora("normal", {
  weights: ["500", "600", "700"],
  subsets: ["latin"],
}).fontFamily;
