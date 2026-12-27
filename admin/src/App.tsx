import type { ReactNode } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import { AdminLayout } from "./components/AdminLayout";
import { EmptyState } from "./components/ui";
import { AfterSalesPage } from "./pages/AfterSalesPage";
import { InventoryPage } from "./pages/InventoryPage";
import { LoginPage } from "./pages/LoginPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductsPage } from "./pages/ProductsPage";

function ProtectedRoute() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "ADMIN") {
    return (
      <div className="page">
        <div className="cut-card">
          <EmptyState
            title="当前账号无权访问商品与库存管理"
            description="经营终端的商品、SKU、价格与库存调整仅对管理员开放。售后专员可以处理订单履约与售后工单。"
            action={
              <Link to="/orders" className="btn btn--primary">
                前往订单履约
              </Link>
            }
          />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function RoleHome() {
  const { user } = useAuth();
  return <Navigate to={user?.role === "SUPPORT" ? "/orders" : "/products"} replace />;
}

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route index element={<RoleHome />} />
          <Route path="/products" element={<AdminOnly><ProductsPage /></AdminOnly>} />
          <Route path="/inventory" element={<AdminOnly><InventoryPage /></AdminOnly>} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/after-sales" element={<AfterSalesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/products" replace />} />
    </Routes>
  );
}
