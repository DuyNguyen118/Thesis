// Kiểm tra server + kết nối database (chỉ đọc).
import type { Request, Response } from "express";
import { getHealth } from "../services/health.service";

export async function check(_req: Request, res: Response) {
  res.json(await getHealth());
}
