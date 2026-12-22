// Toàn bộ đường dẫn của web: thêm màn hình mới thì thêm một <Route> ở đây.
import { Route, Routes } from "react-router";
import ChangePasswordPage from "@/screens/auth/change-password";
import LoginPage from "@/screens/auth/login";
import Home from "@/screens/home/home";
import ProfilePage from "@/screens/profile/profile";
import SubmitPage from "@/screens/submit/submit";
import { RequireStudent } from "./routes/require-student";
import { StudentLayout } from "./layouts/student-layout";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      {/* Các màn cần đăng nhập đặt trong khối này */}
      <Route element={<RequireStudent />}>
        {/* Màn riêng, không có menu: tài khoản còn mật khẩu tạm chỉ vào được màn này */}
        <Route path="/change-password" element={<ChangePasswordPage />} />
        <Route element={<StudentLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>
    </Routes>
  );
}
