// Entry point for the build script in your package.json
import "@hotwired/turbo-rails";
import { Application } from "@hotwired/stimulus";

// Import all controllers explicitly
import IntroController from "./controllers/intro_controller";
import ArenaController from "./controllers/arena_controller";
import ScrambleTextController from "./controllers/scramble_text_controller";

const application = Application.start();

// Register controllers
application.register("intro", IntroController);
application.register("arena", ArenaController);
application.register("scramble-text", ScrambleTextController);

// Enable debugging if needed
// application.debug = true;
