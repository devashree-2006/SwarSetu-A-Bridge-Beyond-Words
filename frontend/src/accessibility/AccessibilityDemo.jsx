
import React from "react";
import {
  AccessibilityProvider,
  useAccessibility
} from "./AccessibilityProvider";

import {
  AccessibilityPanel,
  SpeakButton
} from "./AccessibilityPanel";

function DemoContent() {
  const { t } = useAccessibility();

  const phrases = [
    "needDoctor",
    "needWater",
    "needHelp",
    "pain",
    "thankYou",
    "pleaseWait"
  ];

  return (
    <main style={{
      maxWidth: "850px",
      margin: "30px auto",
      padding: "20px",
      fontFamily: "Arial, sans-serif"
    }}>
      <h1>SwarSetu</h1>
      <p>Accessibility and Multilingual Support Demo</p>

      <AccessibilityPanel />

      <h2>Try communication phrases</h2>

      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: "15px"
      }}>
        {phrases.map(phrase => (
          <div
            key={phrase}
            style={{
              padding: "18px",
              border: "1px solid #ccc",
              borderRadius: "12px"
            }}
          >
            <p>{t(phrase)}</p>
            <SpeakButton text={t(phrase)} />
          </div>
        ))}
      </div>
    </main>
  );
}

export default function AccessibilityDemo() {
  return (
    <AccessibilityProvider>
      <DemoContent />
    </AccessibilityProvider>
  );
}
