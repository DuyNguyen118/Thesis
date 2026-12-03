// /api/auth
import { Router } from "express";
import * as auth from "../controllers/auth.controller";
import { requireAuth } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validate.middleware";
import { loginSchema } from "../validators/auth.validator";

export const authRoutes = Router();

authRoutes.post("/login", validateBody(loginSchema, "Email hoặc mật khẩu không hợp lệ"), auth.login);
authRoutes.post("/logout", auth.logout);
authRoutes.get("/me", requireAuth, auth.me);
