
import React from "react";
import { createRoot } from "react-dom/client";
import AccessibilityDemo from "./AccessibilityDemo";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <AccessibilityDemo />
  </React.StrictMode>
);
