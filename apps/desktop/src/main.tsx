import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./index.css";
import Settings from "./pages/Settings";
import Overlay from "./pages/Overlay";

function Root() {
  const label = getCurrentWindow().label;
  if (label.startsWith("overlay")) {
    document.body.classList.add("overlay");
    return <Overlay />;
  }
  return <Settings />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
