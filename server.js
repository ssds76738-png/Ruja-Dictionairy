const express = require("express");
const path = require("path");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";
const ADMIN_PASSCODE = process.env.RUJA_ADMIN_PASSCODE;

if (!process.env.DATABASE_URL) {
  console.error("Missing DATABASE_URL. Add your Render PostgreSQL connection string as an environment variable.");
  process.exit(1);
}
if (!ADMIN_PASSCODE) {
  console.error("Missing RUJA_ADMIN_PASSCODE. Add it as a Render environment variable.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("localhost") ? false : { rejectUnauthorized: false }
});
app.use(express.json({ limit: "5mb" }));
app.use(express.static(__dirname));

async function seedWords(client, filename) {
  const list = require(filename);
  for (const word of list) {
    // Hu is an explicit user-defined translation, so enforce Hu -> Are.
    if (word.ruja === "Hu" && word.english === "Are") {
      await client.query(
        `INSERT INTO ruja_words (ruja, english, part, category)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (ruja) DO UPDATE SET
           english = EXCLUDED.english, part = EXCLUDED.part, category = EXCLUDED.category`,
        [word.ruja, word.english, word.part || "word", word.category || "Common words"]
      );
    } else {
      await client.query(
        `INSERT INTO ruja_words (ruja, english, part, category)
         VALUES ($1, $2, $3, $4) ON CONFLICT (ruja) DO NOTHING`,
        [word.ruja, word.english, word.part || "word", word.category || "Expanded vocabulary"]
      );
    }
  }
  return list.length;
}

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ruja_words (
      id BIGSERIAL PRIMARY KEY,
      ruja TEXT NOT NULL UNIQUE,
      english TEXT NOT NULL,
      part TEXT NOT NULL DEFAULT 'word',
      category TEXT NOT NULL DEFAULT 'Custom',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const count = await client.query("SELECT COUNT(*)::int AS count FROM ruja_words");
    if (count.rows[0].count === 0) {
      const starterCount = await seedWords(client, "./starter-words.json");
      console.log(`Seeded ${starterCount} original starter words.`);
    }
    const addedCount = await seedWords(client, "./additional-words.json");
    await client.query("COMMIT");
    console.log(`Checked ${addedCount} expanded words. Existing translations were preserved.`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function requireAdmin(req, res, next) {
  if (req.get("x-ruja-admin-passcode") !== ADMIN_PASSCODE) {
    return res.status(401).json({ error: "Incorrect admin passcode." });
  }
  next();
}

app.get("/api/words", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT ruja, english, part, category FROM ruja_words ORDER BY LOWER(ruja)"
    );
    res.json(result.rows);
  } catch (error) {
    console.error("Could not load words:", error);
    res.status(500).json({ error: "Could not load the dictionary." });
  }
});

app.post("/api/admin/login", (req, res) => {
  if (req.body && req.body.passcode === ADMIN_PASSCODE) return res.json({ ok: true });
  return res.status(401).json({ error: "Incorrect passcode." });
});

app.post("/api/words", requireAdmin, async (req, res) => {
  const { ruja, english, part = "word", category = "Custom" } = req.body || {};
  if (typeof ruja !== "string" || typeof english !== "string" ||
      !ruja.trim() || !english.trim() || ruja.length > 40 ||
      english.length > 80 || String(category).length > 35) {
    return res.status(400).json({ error: "Enter a valid Ruja word and English meaning." });
  }
  try {
    const result = await pool.query(
      `INSERT INTO ruja_words (ruja, english, part, category)
       VALUES ($1, $2, $3, $4)
       RETURNING ruja, english, part, category`,
      [ruja.trim(), english.trim(), String(part).slice(0, 20), String(category || "Custom").trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ error: "That Ruja word already exists." });
    console.error("Could not save word:", error);
    res.status(500).json({ error: "Could not save the word." });
  }
});

app.post("/api/words/import", requireAdmin, async (req, res) => {
  const list = req.body && req.body.words;
  if (!Array.isArray(list) || list.length > 10000 ||
      !list.every(w => w && typeof w.ruja === "string" && typeof w.english === "string")) {
    return res.status(400).json({ error: "Invalid dictionary backup." });
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const w of list) {
      await client.query(
        `INSERT INTO ruja_words (ruja, english, part, category)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (ruja) DO UPDATE SET
           english = EXCLUDED.english, part = EXCLUDED.part, category = EXCLUDED.category`,
        [w.ruja.trim(), w.english.trim(), String(w.part || "word"), String(w.category || "Imported")]
      );
    }
    await client.query("COMMIT");
    res.json({ ok: true, imported: list.length });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Import failed:", error);
    res.status(500).json({ error: "Could not import the backup." });
  } finally {
    client.release();
  }
});

app.delete("/api/words", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM ruja_words");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await seedWords(client, "./starter-words.json");
      await seedWords(client, "./additional-words.json");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    res.json({ ok: true });
  } catch (error) {
    console.error("Reset failed:", error);
    res.status(500).json({ error: "Could not reset the dictionary." });
  }
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

initDb()
  .then(() => app.listen(PORT, HOST, () => console.log(`Ruja Dictionary listening on ${HOST}:${PORT}`)))
  .catch(error => {
    console.error("Database initialization failed:", error);
    process.exit(1);
  });
