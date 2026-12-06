// Kiểm tra server + kết nối database: 200 khi DB trả lời, 503 khi không.
import type { Request, Response } from "express";
import { isDatabaseUp } from "@/services/health.service";

export async function check(_req: Request, res: Response) {
  const db = await isDatabaseUp();
  res.status(db ? 200 : 503).json({ ok: db, db: db ? "up" : "down" });
}
