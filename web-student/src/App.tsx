// Toàn bộ đường dẫn của web: thêm màn hình mới thì thêm một <Route> ở đây.
import { Route, Routes } from "react-router";
import { RequireStudent } from "@/components/require-student";
import LoginPage from "@/screens/auth/login";
import Home from "@/screens/home/home";
import SubmitPage from "@/screens/submit/submit";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      {/* Các màn cần đăng nhập đặt trong khối này */}
      <Route element={<RequireStudent />}>
        <Route path="/home" element={<Home />} />
        <Route path="/submit" element={<SubmitPage />} />
      </Route>
    </Routes>
  );
}
