// postgres.js
const { Pool } = require("pg");

// параметры подключения (замени на свои)
const pool = new Pool({
  user: "postgres",
  host: "localhost",
  database: "postgres",
  password: "password",
  port: 5555,
});

module.exports = pool;
