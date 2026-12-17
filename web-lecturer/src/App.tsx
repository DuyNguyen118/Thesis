// Toàn bộ đường dẫn của web: thêm màn hình mới thì thêm một <Route> ở đây.
import { Route, Routes } from "react-router";
import LoginPage from "@/screens/auth/login";
import Home from "@/screens/home/home";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
    </Routes>
  );
}
