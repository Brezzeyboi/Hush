import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { App } from "./App";
import { views } from "./ui";
import { start } from "virtual:hush-player";
import "./styles/style.css";
import "./styles/plus.css";
import "./styles/feed.css";
import "./styles/player.css";
import "./styles/charm.css";
import "./styles/studio.css";
import "./styles/connect.css";
import "./styles/desktop.css";

const root = createRoot(document.getElementById("root")!);
flushSync(() => root.render(<App />));
start(views);
