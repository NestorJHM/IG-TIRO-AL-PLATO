import { createPlayerScene } from "./player-scene.js";
import { createGameApp } from "./app.js";

await document.fonts?.load('16px "Arcade"');

const playerScene = createPlayerScene();
const app = createGameApp(playerScene);

playerScene.renderer.setAnimationLoop((time) => app.update(time));
