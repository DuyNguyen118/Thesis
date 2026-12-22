// Toàn bộ đường dẫn của web: thêm màn hình mới thì thêm một <Route> ở đây.
import { Route, Routes } from "react-router";
import { RequireStudent } from "@/components/require-student";
import { StudentLayout } from "@/components/student-layout";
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
        <Route element={<StudentLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
