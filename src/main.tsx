import "@fontsource-variable/archivo/standard.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./interface/App";
import "./interface/styles.css";

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
