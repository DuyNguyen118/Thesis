// /api/docs (Swagger UI) và /api/docs.json (OpenAPI thô, dùng cho Postman / sinh client)
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { openApiDocument } from "../docs/openapi";

export const docsRoutes = Router();

docsRoutes.get("/docs.json", (_req, res) => {
  res.json(openApiDocument);
});
docsRoutes.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(openApiDocument, {
    customSiteTitle: "API M02/M03",
    swaggerOptions: { withCredentials: true, persistAuthorization: true },
  }),
);
