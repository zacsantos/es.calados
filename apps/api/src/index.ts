import express, { type ErrorRequestHandler } from "express";

const app = express();
const port = Number(process.env.PORT ?? 3001);

app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));
app.get("/health", (_request, response) => response.json({ status: "ok", service: "escalados-api" }));
app.use((_request, response) => response.status(404).json({ error: "Rota não encontrada." }));
const errors: ErrorRequestHandler = (error, _request, response, _next) => {
  console.error("Erro não tratado na API:", error);
  response.status(500).json({ error: "Ocorreu um erro interno." });
};
app.use(errors);

app.listen(port, () => console.info(`API disponível em http://localhost:${port}`));
