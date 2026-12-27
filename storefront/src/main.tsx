import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <main className="boot-screen">
      <p className="boot-kicker">XIAOMAN · SILVER EDITION</p>
      <h1>小满商城</h1>
      <p>白银金色主题正在装载，商品与订单能力即将接入。</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
