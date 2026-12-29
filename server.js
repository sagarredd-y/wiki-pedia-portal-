const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});

app.use(express.static(PUBLIC_DIR, {
  dotfiles: "deny",
  index: "index.html",
  extensions: ["html"]
}));

app.get("*", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("========================================");
  console.log(" WIKI-VISION HR PRESENTATION WEBSITE");
  console.log(" Website server: http://localhost:" + PORT);
  console.log(" Mode: Static website only");
  console.log(" AI agent: Not exposed");
  console.log(" Terminal: Not exposed");
  console.log("========================================");
});
