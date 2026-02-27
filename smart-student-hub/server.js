// server.js (FULL WORKING BACKEND - UPDATED)
// ✅ Routes supported:
// POST   /api/users/signup
// POST   /api/users/login
// POST   /api/blogs/create
// GET    /api/blogs
// GET    /api/my-blogs?authorEmail=...
// PUT    /api/blogs/:id
// DELETE /api/blogs/:id
// POST   /api/blogs/:id/like        ✅ NEW
// POST   /api/blogs/:id/unlike      ✅ NEW
// POST   /api/ai/generate-blog

require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

// ✅ Gemini SDK you installed: npm i @google/genai
const { GoogleGenAI } = require("@google/genai");

const app = express();
const PORT = process.env.PORT || 8000;
const JWT_SECRET = process.env.JWT_SECRET || "secretkey";

// Middleware
app.use(
  cors({
    origin: ["http://localhost:3000"],
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

/* =======================
   MongoDB Connection
======================= */
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("MongoDB Connected ✅");
    console.log("Connected DB:", mongoose.connection.name);
  })
  .catch((err) => console.log("MongoDB Error ❌", err));

/* =======================
   Schemas
======================= */
const userSchema = new mongoose.Schema({
  username: { type: String, default: "" },
  email: {
    type: String,
    unique: true,
    required: true,
    lowercase: true,
    trim: true,
  },
  password: { type: String, required: true },
});

const User = mongoose.model("User", userSchema);

// ✅ UPDATED: likes added
const blogSchema = new mongoose.Schema({
  title: { type: String, required: true },
  content: { type: String, required: true },

  image: { type: String, default: "" },
  summary: { type: String, default: "" },

  likes: { type: Number, default: 0 }, // ✅ NEW

  authorEmail: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },

  createdAt: { type: Date, default: Date.now },
});

const Blog = mongoose.model("Blog", blogSchema);

/* =======================
   (Optional) JWT middleware
======================= */
const authMiddleware = (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) return res.status(401).json({ message: "No token" });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

/* =======================
   AUTH ROUTES
======================= */

// ✅ Signup
app.post("/api/users/signup", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password required." });
    }

    const cleanEmail = email.toLowerCase().trim();

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res
        .status(400)
        .json({ message: "User already exists. Please login." });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = new User({
      username: username || "",
      email: cleanEmail,
      password: hashed,
    });

    await user.save();
    return res.json({ message: "Signup success ✅" });
  } catch (err) {
    console.log("Signup error:", err);
    return res.status(500).json({ message: "Signup failed." });
  }
});

// ✅ Login
app.post("/api/users/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const cleanEmail = (email || "").toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(400).json({ message: "User not found. Please signup." });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(400).json({ message: "Invalid credentials." });

    const token = jwt.sign(
      { email: user.email, username: user.username },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    return res.json({
      message: "Login success ✅",
      token,
      user: { email: user.email, username: user.username },
    });
  } catch (err) {
    console.log("Login error:", err);
    return res.status(500).json({ message: "Login failed." });
  }
});

/* =======================
   BLOG ROUTES
======================= */

// ✅ Create Blog
app.post("/api/blogs/create", async (req, res) => {
  try {
    const { title, content, authorEmail, image } = req.body;

    if (!title || !content || !authorEmail) {
      return res
        .status(400)
        .json({ message: "Title, content, authorEmail required." });
    }

    const blog = new Blog({
      title,
      content,
      authorEmail: authorEmail.toLowerCase().trim(),
      image: image || "",
      likes: 0,
    });

    await blog.save();
    return res.json({ message: "Blog created ✅" });
  } catch (err) {
    console.log("Blog create error:", err);
    return res.status(500).json({ message: "Blog creation failed." });
  }
});

// ✅ Get All Blogs
app.get("/api/blogs", async (req, res) => {
  try {
    const blogs = await Blog.find().sort({ createdAt: -1 });
    return res.json(blogs);
  } catch (err) {
    console.log("Get blogs error:", err);
    return res.status(500).json({ message: "Failed to load blogs." });
  }
});

// ✅ Get My Blogs
app.get("/api/my-blogs", async (req, res) => {
  try {
    const email = (req.query.authorEmail || "").toLowerCase().trim();
    if (!email) {
      return res.status(400).json({ message: "authorEmail required in query." });
    }

    const blogs = await Blog.find({ authorEmail: email }).sort({ createdAt: -1 });
    return res.json(blogs);
  } catch (err) {
    console.log("Get my blogs error:", err);
    return res.status(500).json({ message: "Failed to load your blogs." });
  }
});

// ✅ Like Blog (NEW)
app.post("/api/blogs/:id/like", async (req, res) => {
  try {
    const { id } = req.params;

    const blog = await Blog.findById(id);
    if (!blog) return res.status(404).json({ message: "Blog not found." });

    blog.likes = (blog.likes || 0) + 1;
    await blog.save();

    return res.json(blog);
  } catch (err) {
    console.log("Like error:", err);
    return res.status(500).json({ message: "Failed to like blog." });
  }
});

// ✅ Unlike Blog (NEW)
app.post("/api/blogs/:id/unlike", async (req, res) => {
  try {
    const { id } = req.params;

    const blog = await Blog.findById(id);
    if (!blog) return res.status(404).json({ message: "Blog not found." });

    blog.likes = Math.max((blog.likes || 0) - 1, 0);
    await blog.save();

    return res.json(blog);
  } catch (err) {
    console.log("Unlike error:", err);
    return res.status(500).json({ message: "Failed to unlike blog." });
  }
});

// ✅ Delete Blog
app.delete("/api/blogs/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const deleted = await Blog.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: "Blog not found." });

    return res.json({ message: "Blog deleted ✅" });
  } catch (err) {
    console.log("Delete error:", err);
    return res.status(500).json({ message: "Failed to delete blog." });
  }
});

// ✅ Update Blog (Edit)
app.put("/api/blogs/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { title, content, image, summary } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: "Title and content required." });
    }

    const updated = await Blog.findByIdAndUpdate(
      id,
      {
        title,
        content,
        image: image ?? undefined,
        summary: summary ?? undefined,
      },
      { new: true }
    );

    if (!updated) return res.status(404).json({ message: "Blog not found." });

    return res.json({ message: "Blog updated ✅", blog: updated });
  } catch (err) {
    console.log("Update error:", err);
    return res.status(500).json({ message: "Failed to update blog." });
  }
});

/* =======================
   🤖 Gemini AI Blog Generator
======================= */
app.post("/api/ai/generate-blog", async (req, res) => {
  try {
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: "Title is required" });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "Missing GEMINI_API_KEY in .env" });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
Write a well-structured blog post for college students.

Title: ${title}

Include:
- Introduction
- 3 to 5 headings
- Bullet points where needed
- Short conclusion

Make it simple, clear, and student-friendly.
Return ONLY the blog content.
`.trim();

    const result = await ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    });

    const text =
      result?.text ||
      result?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
      "";

    if (!text) {
      return res.status(500).json({ error: "Gemini returned empty response." });
    }

    return res.json({ content: text });
  } catch (error) {
    console.error("Gemini Error:", error);

    const status = error?.status || 500;
    if (status === 429) {
      return res.status(429).json({
        error:
          "Gemini quota exceeded (429). Please enable billing / wait and retry / use a different project.",
      });
    }

    return res.status(500).json({ error: "Failed to generate blog" });
  }
});

/* =======================
   Health check
======================= */
app.get("/", (req, res) => res.send("Server running ✅"));

/* =======================
   Start server
======================= */
app.listen(PORT, () => console.log(`Server running on port ${PORT} 🚀`));