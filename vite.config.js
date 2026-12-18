import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    {
      name: "omit-transcription-notes",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/data/recipes.json")) {
          return JSON.stringify(JSON.parse(code), (key, value) =>
            key === "reviewNotes" ? undefined : value,
          );
        }
      },
    },
  ],
});
