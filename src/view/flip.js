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
    this.moving = [];
  }

  // FACE SETTER
  // Sets new faces at once, staying on the same one when there are as many as
  // before, and starts turning them when there are several.
  set(faces, animation) {
    const same = faces.length === this.faces.length;
    this.faces = faces;
    this.animation = animation;
    if (!same) this.at = 0;
    this.moving.forEach((a) => a.cancel());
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
    this.moving = this.animation === "flip" ? this.flip(old.node, next.node) : this.slide(old.node, next.node);
    const [leaving] = this.moving;
    leaving.finished.then(() => {
      leaving.cancel();
      if (this.faces[this.at] !== old) old.node.remove();
    }, () => {});
  }

  // FACE SLIDER
  // Slides the old face up and out with the new one below it, and returns the
  // animations, the old face's first.
  slide(old, next) {
    const timing = { duration: TURN, fill: "both", easing: "cubic-bezier(.16,1,.3,1)" };
    return [
      old.animate({ transform: ["translateY(0)", "translateY(-100%)"] }, timing),
      next.animate({ transform: ["translateY(100%)", "translateY(0)"] }, { ...timing, fill: "backwards" }),
    ];
  }

  // TILE FLIPPER
  // Flips the whole tile over, changing its face while it is edge-on, and
  // returns the animations, the old face's first.
  flip(old, next) {
    // Turns by an angle, as seen from three times the tile's height away.
    const turned = (angle) => `perspective(300cqh) rotateX(${angle}deg)`;
    const over = [
      { transform: turned(0), easing: "cubic-bezier(.32,0,.67,0)" },
      { transform: turned(90), offset: 0.5 },
      { transform: turned(-90), offset: 0.5, easing: "cubic-bezier(.33,1,.68,1)" },
      { transform: turned(0) },
    ];
    // The link stays flat, so the tile can be selected throughout.
    const parts = [...this.box.closest(".tile").children].filter((part) => !part.matches(".hit"));
    // Goes from one opacity to the other halfway, without fading.
    const swap = (from, to) => [{ opacity: from }, { opacity: from, offset: 0.5 }, { opacity: to, offset: 0.5 }, { opacity: to }];
    return [
      old.animate(swap(1, 0), { duration: TURN, fill: "forwards" }),
      next.animate(swap(0, 1), TURN),
      ...parts.map((part) => part.animate(over, TURN)),
    ];
  }

  // FLIPPER STOPPER
  // Stops turning for good.
  stop() {
    clearTimeout(this.timer);
    this.faces = [];
  }
}
