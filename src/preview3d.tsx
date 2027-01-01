import { createRoot } from "react-dom/client";
import "./styles.css";
import MoveFigure3D from "./components/MoveFigure3D";
const list = (new URLSearchParams(location.search).get("m") ?? "squat,pushup,deadlift,kbSwing,jump,lunge").split(",");
createRoot(document.getElementById("root")!).render(
  <div style={{ display: "grid", gridTemplateColumns: new URLSearchParams(location.search).get("cols") === "1" ? "1fr" : "1fr 1fr", gap: 10, padding: 10 }}>
    {list.map((m) => (
      <div key={m} style={{ background: "#11151f", borderRadius: 18, overflow: "hidden" }}>
        <MoveFigure3D pattern={m} label={m} />
        <div style={{ color: "#fff", font: "600 13px system-ui", padding: "0 10px 8px" }}>{m}</div>
      </div>
    ))}
  </div>,
);
