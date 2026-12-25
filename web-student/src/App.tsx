// Toàn bộ đường dẫn của web: thêm màn hình mới thì thêm một <Route> ở đây.
import { Navigate, Route, Routes } from "react-router";
import { StudentLayout } from "@/layouts/student-layout";
import { RequireStudent } from "@/routes/require-student";
import ChangePasswordPage from "@/screens/auth/change-password";
import LoginPage from "@/screens/auth/login";
import Home from "@/screens/home/home";
import ProfilePage from "@/screens/profile/profile";
import SubmitPage from "@/screens/submit/submit";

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
      {/* Đường dẫn không tồn tại: về Tổng quan, chưa đăng nhập thì RequireStudent chuyển tiếp về trang đăng nhập */}
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
  );
}
