import { copyFile, mkdir } from "node:fs/promises";

await mkdir("docs/quotes", { recursive: true });
await copyFile("artifacts/quotes.html", "docs/quotes/index.html");
