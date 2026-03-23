import React from "react";
import ReactDOM from "react-dom/client";
import { SpotlightOverlay } from "./components/SpotlightOverlay";
import "./index.css";
import { initTheme } from "./lib/theme";

initTheme();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SpotlightOverlay />
  </React.StrictMode>
);
