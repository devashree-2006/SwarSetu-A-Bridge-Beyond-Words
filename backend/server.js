
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import messageRoutes from "./routes/messages.js";
import responseRoutes from "./routes/responses.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "SwarSetu backend is running!"
  });
});

app.use("/api/messages", messageRoutes);
app.use("/api/responses", responseRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "API endpoint not found"
  });
});

app.listen(PORT, () => {
  console.log(`SwarSetu backend running at http://localhost:${PORT}`);
});
