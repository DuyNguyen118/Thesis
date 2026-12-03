// /api/auth
import { Router } from "express";
import * as auth from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

export const authRoutes = Router();

authRoutes.post("/login", auth.login);
authRoutes.post("/logout", auth.logout);
authRoutes.get("/me", requireAuth, auth.me);
