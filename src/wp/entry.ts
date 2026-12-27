/**
 * The page asks for app.js?ver=…, a part of the desk (the map) would ask for app.js without it: for a browser these are two
 * programs with two Reacts, and the desk falls down. So app.js only opens the desk; everything lives in parts whose names
 * change with their contents, and nobody imports app.js.
 */
void import("./main").then((desk) => desk.openDesk());
