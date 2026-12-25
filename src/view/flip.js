// =============================================================================
// FLIP
// =============================================================================
// Turns a live tile through its faces, by sliding or as a 3D flip.

import { lessMotion } from "./dom.js";

const MIN_WAIT = 6000, EXTRA_WAIT = 4000, MIN_FIRST = 2000, EXTRA_FIRST = 6000;
const TURN = 700;

let still = false;


// STILLNESS SETTER
// Sets whether every tile holds its face, as during a drag.
export function holdFaces(on) {
  still = on;
}


// Shows a list of faces in a box one at a time; `shown` is called with each
// face as it appears.
export class Flipper {
  constructor(box, shown) {
    this.box = box;
    this.shown = shown;
    this.faces = [];
    this.at = 0;
    this.timer = 0;
  }

  // FACE SETTER
  // Sets new faces at once, staying on the same one when there are as many as
  // before, and starts turning them when there are several.
  set(faces, animation) {
    const same = faces.length === this.faces.length;
    this.faces = faces;
    this.animation = animation;
    if (!same) this.at = 0;
    this.box.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    this.box.replaceChildren(faces[this.at].node);
    this.shown(faces[this.at]);
    if (!same || !this.timer) this.wait(MIN_FIRST, EXTRA_FIRST);
  }

  // NEXT TURN WAITER
  // Waits a random time, so tiles do not all turn together.
  wait(least = MIN_WAIT, extra = EXTRA_WAIT) {
    clearTimeout(this.timer);
    this.timer = 0;
    if (this.faces.length < 2) return;
    this.timer = setTimeout(() => {
      if (!this.busy()) this.turn();
      this.wait();
    }, least + Math.random() * extra);
  }

  // ATTENTION CHECKER
  // Checks whether the tile should stay as it is: nobody can see it turn, or
  // someone is using it.
  busy() {
    return still || document.hidden || !this.box.isConnected ||
      this.box.closest(".tile")?.matches(":focus-within, :active, .dragging");
  }

  // FACE TURNER
  // Turns to the next face.
  turn() {
    const old = this.faces[this.at];
    this.at = (this.at + 1) % this.faces.length;
    const next = this.faces[this.at];
    this.box.append(next.node);
    this.shown(next);
    if (lessMotion()) {
      old.node.remove();
      return;
    }
    const flip = this.animation === "flip";
    const [out, into] = flip
      ? [["rotateX(0)", "rotateX(90deg)"], ["rotateX(-90deg)", "rotateX(0)"]]
      : [["translateY(0)", "translateY(-100%)"], ["translateY(100%)", "translateY(0)"]];
    // The flip shows one face at a time, so each half takes half the time.
    const half = flip ? TURN / 2 : TURN;
    const slide = "cubic-bezier(.16,1,.3,1)";
    next.node.animate({ transform: into }, {
      duration: half, delay: flip ? half : 0, fill: "backwards",
      easing: flip ? "cubic-bezier(.33,1,.68,1)" : slide,
    });
    const leaving = old.node.animate({ transform: out }, {
      duration: half, fill: "forwards", easing: flip ? "cubic-bezier(.32,0,.67,0)" : slide,
    });
    leaving.finished.then(() => {
      leaving.cancel();
      if (this.faces[this.at] !== old) old.node.remove();
    }, () => {});
  }

  // FLIPPER STOPPER
  // Stops turning for good.
  stop() {
    clearTimeout(this.timer);
    this.faces = [];
  }
}
