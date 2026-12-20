import { Window } from "happy-dom";

globalThis.window = new Window();
globalThis.document = window.document;
await import("./clicks.js");
await window.happyDOM.close();
