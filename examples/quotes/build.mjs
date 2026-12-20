import { gzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const approaches = [
  ["react", "React effects"],
  ["react19", "React 19 use"],
  ["solid", "React Solid Signals"],
  ["query", "TanStack Query"],
];
const escape = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const read = file => readFile(new URL(file, import.meta.url), "utf8");
const cards = [], sources = [], tabs = [];
for (const [name, title] of approaches) {
  const code = await read(name + ".js");
  const counted = code.split("\n").filter(line => line.trim() && !line.trim().startsWith("//"));
  const lines = counted.length;
  const chars = counted.join("\n").length;
  const selected = name === "solid";
  const single = await Bun.build({
    entrypoints: [`examples/quotes/${name}.js`],
    target: "browser", format: "esm", minify: true,
    external: ["react", "react-dom"], define: { "process.env.NODE_ENV": '"production"' },
  });
  const bytes = gzipSync(new Uint8Array(await single.outputs[0].arrayBuffer()), { level: 9 }).length;
  console.log(title, lines, "lines,", chars, "characters,", bytes, "bytes gzip");
  cards.push(`<section id="${name}"><h2>${title}</h2>
    <div class="result" aria-live="polite"></div>
    <dl>${["requests","aborted","commits"].map(key =>
      `<div><dt>${key}</dt><dd class="${key}">0</dd></div>`).join("")}</dl>
    <footer>${lines} lines · ${chars} characters<br>${bytes.toLocaleString("en-US")} bytes gzip</footer></section>`);
  tabs.push(`<button data-source="${name}" aria-pressed="${selected}">${title}</button>`);
  sources.push(`<pre id="source-${name}" ${selected ? "" : "hidden"}><code>${escape(code)}</code></pre>`);
}
const { outputs } = await Bun.build({
  entrypoints: ["examples/quotes/demo.jsx"], format: "iife",
  target: "browser", minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
});
const script = await outputs[0].text();
const html = (await read("index.html"))
  .replace("<!--cards-->", () => cards.join(""))
  .replace("<!--tabs-->", () => tabs.join(""))
  .replace("<!--sources-->", () => sources.join(""))
  .replace("<!--bundle-->", () => "<script>" + script.replace(/<\/script/gi, "<\\/script") + "</script>");
await mkdir("artifacts", { recursive: true });
await writeFile("artifacts/quotes.html", html);
