const { getDefaultConfig } = require("@react-native/metro-config");
const { runBuild, loadConfig } = require("metro");
const { execFileSync } = require("node:child_process");

(async () => {
  const config = await loadConfig({ cwd: __dirname, maxWorkers: 2 }, getDefaultConfig(__dirname));
  await runBuild(config, { entry: "app.js", platform: "android", dev: false, minify: true, out: "app.bundle" });
  execFileSync("node_modules/hermes-compiler/hermesc/linux64-bin/hermesc",
    ["-emit-binary", "-out", "app.hbc", "app.bundle.js"], { stdio: ["ignore", "inherit", "pipe"] });
})().catch(e => { console.error(e.message, e.stderr?.toString().slice(-800)); process.exitCode = 1; });
