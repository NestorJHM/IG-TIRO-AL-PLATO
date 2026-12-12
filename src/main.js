import { createPlayerScene } from "./player-scene.js";
import { createGameApp } from "./app.js";

const playerScene = createPlayerScene();
const app = createGameApp(playerScene);

playerScene.renderer.setAnimationLoop((time) => app.update(time));
