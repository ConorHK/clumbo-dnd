import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "./ui/App";
import { applyTextSize, applyTheme, loadTextSize, loadTheme } from "./ui/theme";

applyTheme(loadTheme());
applyTextSize(loadTextSize());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
