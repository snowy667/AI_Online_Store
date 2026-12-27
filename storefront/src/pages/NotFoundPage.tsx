import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="store-page">
      <div className="missing-panel cut-card">
        <span className="missing-panel__index">404</span>
        <p className="eyebrow">LOST IN THE SILVER LIGHT</p>
        <h1>这一页没有陈列任何器物</h1>
        <p>链接可能已经改变。回到本期甄选，继续寻找恰好合用的日常好物。</p>
        <div className="missing-panel__actions">
          <Link to="/" className="btn btn--primary btn--tall">
            <ArrowLeft size={17} aria-hidden="true" />
            返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
