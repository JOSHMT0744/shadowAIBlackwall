// Entry point for the build script in your package.json
import "@hotwired/turbo-rails";
import { Application } from "@hotwired/stimulus";

// Import all controllers explicitly
import IntroController from "./controllers/intro_controller";
import ArenaController from "./controllers/arena_controller";
import ScrambleController from "./controllers/scramble_controller";
import DevilHeadController from "./controllers/devil_head_controller";
import EmissionController from "./controllers/emission_controller";
import MenuController from "./controllers/menu_controller";
import VaultSphereController from "./controllers/vault_sphere_controller";
import ArenaDocController from "./controllers/arena_doc_controller";
import ScrambleTextController from "./controllers/scramble_text_controller";

const application = Application.start();

// Register controllers
application.register("intro", IntroController);
application.register("arena", ArenaController);
application.register("scramble", ScrambleController);
application.register("devil-head", DevilHeadController);
application.register("emission", EmissionController);
application.register("arena-doc", ArenaDocController);
application.register("scramble-text", ScrambleTextController);
application.register("menu", MenuController);
application.register("vault-sphere", VaultSphereController);

// Enable debugging if needed
// application.debug = true;
