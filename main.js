// main.js
const express = require("express");
const bodyParser = require("body-parser");
const pool = require("./postgres");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 3000;

app.use(bodyParser.json());

const WORLDS_DIR = path.join(__dirname, "uploads/worlds");
const PREVIEWS_DIR = path.join(__dirname, "uploads/previews");

// Убедимся что папки есть
fs.mkdirSync(WORLDS_DIR, { recursive: true });
fs.mkdirSync(PREVIEWS_DIR, { recursive: true });

// Раздача статики
app.use("/static/worlds", express.static(WORLDS_DIR));
app.use("/static/previews", express.static(PREVIEWS_DIR));

// Настройка multer для загрузки zip + картинки
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === "world") {
      cb(null, WORLDS_DIR);
    } else if (file.fieldname === "preview") {
      cb(null, PREVIEWS_DIR);
    }
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + file.originalname;
    cb(null, uniqueName);
  },
});

const upload = multer({ storage });

// Простой роут
app.get("/", (req, res) => {
  res.send("Сервер работает!");
});

// Получение всех пользователей из таблицы "users"
app.get("/users", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM users");
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Ошибка при запросе к БД");
  }

  try {
    console.log(1 + 1);
  } catch (err) {
    console.log(err);
  }
});

// Добавление пользователя
app.post("/users", async (req, res) => {
  const { login, password } = req.body;
  try {
    let result = await pool.query("SELECT * FROM users WHERE login=$1", [
      login,
    ]);
    if (result.rowCount != 0) {
      throw Error("Такой login уже используется");
    }

    result = await pool.query(
      "INSERT INTO users (login, password) VALUES ($1, $2) RETURNING *",
      [login, password]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).send("Ошибка при добавлении в БД: " + err);
  }
});

app.post(
  "/worlds",
  upload.fields([
    { name: "world", maxCount: 1 },
    { name: "preview", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const { name } = req.body;
      const worldFile = req.files["world"]?.[0];
      const previewFile = req.files["preview"]?.[0];

      if (!name || !worldFile || !previewFile) {
        return res
          .status(400)
          .send("Нужно передать name, world.zip и preview.png/jpg");
      }

      // Пути к статике
      const worldPath = `/static/worlds/${worldFile.filename}`;
      const previewPath = `/static/previews/${previewFile.filename}`;

      // Запись в базу
      const result = await pool.query(
        "INSERT INTO worlds (name, zip_path, preview_path) VALUES ($1, $2, $3) RETURNING *",
        [name, worldPath, previewPath]
      );

      res.json(result.rows[0]);
    } catch (err) {
      console.error(err);
      res.status(500).send("Ошибка загрузки");
    }
  }
);

// GET /worlds — список миров
app.get("/worlds", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM worlds ORDER BY created_at DESC"
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send("Ошибка при получении миров");
  }
});

// DELETE /worlds/:id
app.delete("/worlds/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Найти мир
    const result = await pool.query("SELECT * FROM worlds WHERE id = $1", [id]);
    if (result.rows.length === 0) {
      return res.status(404).send("Мир не найден");
    }

    const world = result.rows[0];

    // 2. Удалить файлы с диска
    const worldFile = path.join(
      __dirname,
      world.zip_path.replace("/static", "uploads")
    );
    const previewFile = path.join(
      __dirname,
      world.preview_path.replace("/static", "uploads")
    );

    if (fs.existsSync(worldFile)) {
      fs.unlinkSync(worldFile);
    }
    if (fs.existsSync(previewFile)) {
      fs.unlinkSync(previewFile);
    }

    // 3. Удалить запись из базы
    await pool.query("DELETE FROM worlds WHERE id = $1", [id]);

    res.json({ message: `Мир ${id} удалён` });
  } catch (err) {
    console.error(err);
    res.status(500).send("Ошибка при удалении");
  }
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});
