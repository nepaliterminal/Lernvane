import { lazy } from "react";
import { createRoot } from "react-dom/client";
import LazyStudyTool from "./LazyStudyTool";
import "./theme.css";
import "./styles.css";
import "katex/dist/katex.min.css";
import "./workspace-polish.css";
import { App } from "./AppShell";
import "./sunset/sunset.css";

const Admin = lazy(() => import("./Admin"));

createRoot(document.getElementById("root")!).render(
  location.pathname.replace(/\/$/, "") === "/admin" ? (
    <LazyStudyTool>
      <Admin />
    </LazyStudyTool>
  ) : (
    <App />
  ),
);
