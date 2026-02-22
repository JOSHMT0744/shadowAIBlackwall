const fs = require("fs");
const path = require("path");

const DATA_PATH = path.join(process.cwd(), "data", "vaults.json");

function readStore() {
  try {
    const raw = fs.readFileSync(DATA_PATH, "utf-8");
    console.log("File read successfully, length:", raw.length);
    const data = JSON.parse(raw);
    console.log("JSON parsed successfully, keys:", Object.keys(data));
    return data;
  } catch (e) {
    console.error("Error reading/parsing store:", e.message);
    throw e;
  }
}

try {
  const store = readStore();
  console.log("Read success!");
  fs.writeFileSync(DATA_PATH, JSON.stringify(store, null, 2), "utf-8");
  console.log("Write success!");
} catch (e) {
  console.error("Test failed:", e.message);
  process.exit(1);
}
