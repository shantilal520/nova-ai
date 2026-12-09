import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(express.static(__dirname));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, image, mimeType, previousInteractionId } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: "Gemini API key missing. Check your .env file."
      });
    }

    if ((!message || !message.trim()) && !image) {
      return res.status(400).json({
        error: "Please enter a message or upload an image."
      });
    }

    if (image && (
      typeof image !== "string" ||
      image.length > 10 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(mimeType)
    )) {
      return res.status(400).json({
        error: "Invalid image. Use JPG, PNG or WebP under 7 MB."
      });
    }

    const content = [];

    if (message?.trim()) {
      content.push({
        type: "text",
        text: message.trim().slice(0, 12000)
      });
    }

    if (image) {
      content.push({
        type: "image",
        data: image,
        mime_type: mimeType
      });
    }

    const payload = {
      model: "gemini-4-hydrogen",
      input: content.length === 1 && content[0].type === "text"
        ? content[0].text
        : content
    };

    if (
      typeof previousInteractionId === "string" &&
      /^[a-zA-Z0-9_-]{1,200}$/.test(previousInteractionId)
    ) {
      payload.previous_interaction_id = previousInteractionId;
    }

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
          "Api-Revision": "2026-05-20"
        },
        body: JSON.stringify(payload)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(response.status).json({
        error: data.error?.message || "Gemini API request failed."
      });
    }

    res.json({
      reply: data.output_text || "No text response received.",
      interactionId: data.id
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Server error. Please try again."
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`NOVA AI running on port ${PORT}`);
});
