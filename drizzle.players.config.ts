import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",

  schema: ["./database/players/schema.ts", "./database/players/characters.ts"],

  out: "./database/players/migrations",
});
