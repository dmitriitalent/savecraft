// main.js
const express = require("express");
const bodyParser = require("body-parser");
const sqlite3 = require("sqlite3").verbose();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = 3000;

app.use(bodyParser.json());

// Подключение к SQLite
const db = new sqlite3.Database("database.sqlite", (err) => {
  if (err) {
    console.error("Ошибка подключения к SQLite:", err);
  } else {
    console.log("Подключено к SQLite");
  }
});

// Инициализация таблиц
db.serialize(() => {
  db.run(
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      login TEXT UNIQUE,
      password TEXT
    )`
  );

  db.run(
    `CREATE TABLE IF NOT EXISTS worlds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      zip_path TEXT,
      preview_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`
  );
});

// Пути
const WORLDS_DIR = path.join(__dirname, "uploads/worlds");
const PREVIEWS_DIR = path.join(__dirname, "uploads/previews");

fs.mkdirSync(WORLDS_DIR, { recursive: true });
fs.mkdirSync(PREVIEWS_DIR, { recursive: true });

// Раздача статики
app.use("/static/worlds", express.static(WORLDS_DIR));
app.use("/static/previews", express.static(PREVIEWS_DIR));

// Настройка multer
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

// Тестовый роут
app.get("/", (req, res) => {
  res.send("Сервер работает!");
});

// Получение пользователей
app.get("/users", (req, res) => {
  db.all("SELECT * FROM users", (err, rows) => {
    if (err) return res.status(500).send("Ошибка при запросе к БД");
    res.json(rows);
  });
});

// Добавление пользователя
app.post("/users", (req, res) => {
  const { login, password } = req.body;

  db.get("SELECT * FROM users WHERE login = ?", [login], (err, row) => {
    if (err) return res.status(500).send("Ошибка при запросе");
    if (row) return res.status(400).send("Такой login уже используется");

    db.run(
      "INSERT INTO users (login, password) VALUES (?, ?)",
      [login, password],
      function (err) {
        if (err) return res.status(500).send("Ошибка при добавлении в БД");

        db.get(
          "SELECT * FROM users WHERE id = ?",
          [this.lastID],
          (err, user) => {
            if (err) return res.status(500).send("Ошибка при возврате данных");
            res.json(user);
          }
        );
      }
    );
  });
});

// Добавление мира
app.post(
  "/worlds",
  upload.fields([
    { name: "world", maxCount: 1 },
    { name: "preview", maxCount: 1 },
  ]),
  (req, res) => {
    try {
      const { name } = req.body;
      const worldFile = req.files["world"]?.[0];
      const previewFile = req.files["preview"]?.[0];

      if (!name || !worldFile || !previewFile) {
        return res
          .status(400)
          .send("Нужно передать name, world.zip и preview.png/jpg");
      }

      const worldPath = `/static/worlds/${worldFile.filename}`;
      const previewPath = `/static/previews/${previewFile.filename}`;

      db.run(
        "INSERT INTO worlds (name, zip_path, preview_path) VALUES (?, ?, ?)",
        [name, worldPath, previewPath],
        function (err) {
          if (err) return res.status(500).send("Ошибка при записи в БД");

          db.get(
            "SELECT * FROM worlds WHERE id = ?",
            [this.lastID],
            (err, world) => {
              if (err)
                return res.status(500).send("Ошибка при возврате данных");
              res.json(world);
            }
          );
        }
      );
    } catch (err) {
      console.error(err);
      res.status(500).send("Ошибка загрузки");
    }
  }
);

// Получение миров
app.get("/worlds", (req, res) => {
  db.all("SELECT * FROM worlds ORDER BY created_at DESC", (err, rows) => {
    if (err) return res.status(500).send("Ошибка при получении миров");
    res.json(rows);
  });
});

// Удаление мира
app.delete("/worlds/:id", (req, res) => {
  const { id } = req.params;

  db.get("SELECT * FROM worlds WHERE id = ?", [id], (err, world) => {
    if (err) return res.status(500).send("Ошибка при поиске");
    if (!world) return res.status(404).send("Мир не найден");

    const worldFile = path.join(
      __dirname,
      world.zip_path.replace("/static", "uploads")
    );
    const previewFile = path.join(
      __dirname,
      world.preview_path.replace("/static", "uploads")
    );

    if (fs.existsSync(worldFile)) fs.unlinkSync(worldFile);
    if (fs.existsSync(previewFile)) fs.unlinkSync(previewFile);

    db.run("DELETE FROM worlds WHERE id = ?", [id], (err) => {
      if (err) return res.status(500).send("Ошибка при удалении из БД");
      res.json({ message: `Мир ${id} удалён` });
    });
  });
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});
