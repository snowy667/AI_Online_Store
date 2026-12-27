import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

function App() {
  return (
    <main className="boot-screen">
      <p className="boot-kicker">XIAOMAN · OPERATIONS</p>
      <h1>小满经营台</h1>
      <p>商品、库存、订单履约与售后工作台正在装载。</p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
