import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { hasWebGL, loadScene } from "./ui/boot.js";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-condensed/500.css";
import "@fontsource/barlow-condensed/600.css";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/print.css";
import "./styles/boot.css";
import App from "./App.jsx";

// Start the 3D chunk download now, in parallel with React's first render (App's lazy() reuses it).
// Without WebGL the stage shows a message instead, so don't spend the bandwidth.
if (hasWebGL()) loadScene();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
