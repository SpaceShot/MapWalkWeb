import { describe, expect, it } from "vitest";
import archerFile from "../../../public/models/goblin/character-goblin-archer.glb?inline";
import rogueFile from "../../../public/models/goblin/character-goblin.glb?inline";
import knightFile from "../../../public/models/kenney-mini/character-knight.glb?inline";
import { DoorSet } from "../../../src/core/dungeon/DoorSet";
import { DungeonGenerator } from "../../../src/core/dungeon/DungeonGenerator";
import { AnimationClip } from "../../../src/core/models/AnimationClip";
import { Animator } from "../../../src/core/models/Animator";
import { identityBone } from "../../../src/core/models/BoneTransform";
import { loadGlb } from "../../../src/core/models/GltfLoader";
import type { ModelData } from "../../../src/core/models/ModelData";
import { Skeleton } from "../../../src/core/models/Skeleton";
import { findStances, StancePlayer, type Stance } from "../../../src/core/models/StancePlayer";
import { mat4 } from "../../../src/core/models/XnaMath";
import { StepSeconds } from "../../../src/core/replays/Replay";
import { Wanderer } from "../../../src/core/world/Wanderer";
import walks from "../../fixtures/stances.json";

/* Clips that play once, and a character that changes weapons when it stands still for long enough. C#: StancePlayerTests. */
const oneBone = new Skeleton([{ name: "bone", parent: -1, rest: identityBone() }], [0], [mat4()]);

/** A clip that slides the bone from one X to another, so the pose says where in the clip we are. */
const slide = (name: string, seconds: number, from: number, to: number): AnimationClip =>
  new AnimationClip(name, [{ node: 0, translation: AnimationClip.vector3Track([0, seconds], [{ x: from, y: 0, z: 0 }, { x: to, y: 0, z: 0 }]), rotation: undefined, scale: undefined }]);

const twoStances = (): Stance[] => [
  { idle: slide("idle", 1, 0, 0), walk: slide("walk", 1, 0, 0), change: slide("switch-to-sling", 2, 0, 10) },
  { idle: slide("idle-sling", 1, 10, 10), walk: slide("walk-sling", 1, 10, 10), change: slide("switch-to-bow", 1.5, 10, 0) },
];

function run(player: StancePlayer, seconds: number, walking: boolean, standsFor = 0): void {
  for (let t = 0; t < seconds; t += StepSeconds) player.update(walking, Math.max(0, standsFor - t), StepSeconds);
}

const load = async (file: string): Promise<ModelData> => loadGlb("model", await (await fetch(file)).arrayBuffer());

describe("a clip that plays once", () => {
  it("holds its last frame", () => {
    const animator = new Animator(oneBone);
    animator.play(slide("die", 1, 0, 5), false);
    animator.update(0.5);
    expect(animator.finished).toBe(false);
    animator.update(3);
    expect([animator.finished, animator.pose[0]?.translation.x]).toEqual([true, 5]);
  });

  it("stays finished while fading out: starting again would show the old weapon for a moment", () => {
    const animator = new Animator(oneBone);
    animator.play(slide("switch", 1, 0, 10), false);
    animator.update(1);
    animator.play(slide("idle", 1, 10, 10));
    for (let i = 0; i < 30; i++) {
      animator.update(StepSeconds);
      expect(animator.pose[0]?.translation.x).toBeCloseTo(10, 4);
    }
  });
});

describe("changing weapons", () => {
  it("a long pause switches once, and the next one switches back", () => {
    const player = new StancePlayer(oneBone, twoStances());
    run(player, 1, true);
    run(player, 1, false, 6);
    expect(player.switching).toBe(true);
    run(player, 5, false, 5);
    expect([player.current, player.switching, player.clip?.name]).toEqual([1, false, "idle-sling"]);
    run(player, 1, true);
    expect(player.clip?.name).toBe("walk-sling");
    run(player, 4, false, 4);
    expect([player.current, player.clip?.name]).toEqual([0, "idle"]);
  });

  it("a short pause is no time to switch", () => {
    const player = new StancePlayer(oneBone, twoStances());
    for (let i = 0; i < 5; i++) {
      run(player, 1, true);
      run(player, 2, false, 2);
      expect([player.current, player.clip?.name]).toEqual([0, "idle"]);
    }
  });

  it("the archer has two stances, everybody else one", async () => {
    expect(findStances(await load(archerFile)).map((s) => [s.idle?.name, s.walk?.name, s.change?.name]))
      .toEqual([["idle", "walk", "switch-to-sling"], ["idle-sling", "walk-sling", "switch-to-bow"]]);
    for (const file of [knightFile, rogueFile]) expect(findStances(await load(file)).map((s) => s.change)).toEqual([undefined]);
  });

  it("nothing on the archer jumps where one clip follows another (within 5 cm)", async () => {
    const model = await load(archerFile), stances = findStances(model), { skeleton } = model;
    const skinAt = (clip: AnimationClip | undefined, time: number): Float64Array => {
      const pose = skeleton.restPose(), skin = new Float64Array(skeleton.joints.length * 16);
      clip?.sample(time, pose);
      skeleton.computeSkin(pose, skeleton.makeWorldScratch(), skin);
      return skin;
    };
    const furthestMove = (a: Float64Array, b: Float64Array): number => {
      let most = 0;
      for (let i = 0; i < model.vertexCount; i++) {
        const p = model.skinPosition(i, a), q = model.skinPosition(i, b);
        most = Math.max(most, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
      }
      return most;
    };
    stances.forEach(({ idle, change }, i) => {
      expect(furthestMove(skinAt(change, change?.duration ?? 0), skinAt(stances[1 - i]?.idle, 0))).toBeLessThanOrEqual(0.05);
      expect(furthestMove(skinAt(idle, 0), skinAt(change, 0))).toBeLessThanOrEqual(0.05);
    });
  });

  it("the archer switches at the same frames as in C#, in the same poses, and never walks off halfway (20 dungeons, five minutes)", async () => {
    const model = await load(archerFile), { skeleton } = model;
    const skin = new Float64Array(skeleton.joints.length * 16), world = skeleton.makeWorldScratch();
    let posesChecked = 0;
    for (const expected of walks) {
      const player = new StancePlayer(skeleton, findStances(model));
      const grid = new DungeonGenerator(expected.seed).generate();
      const wanderer = new Wanderer(grid, new DoorSet(grid), grid.rooms[0]?.center ?? { x: 0, y: 0 }, expected.seed);
      const poses = new Map(expected.poses.map((p) => [p.frame, p.skin]));
      const changes: string[] = [];
      let last = "";
      for (let frame = 0; frame < 300 * 60; frame++) {
        const wasSwitching = player.switching, stance = player.current;
        wanderer.update(StepSeconds);
        player.update(wanderer.walking, wanderer.standsFor, StepSeconds);
        if (wasSwitching && player.current !== stance) expect(wanderer.walking, `seed ${expected.seed}, frame ${frame}: walked off in the middle of a switch`).toBe(false);
        const now = `${player.clip?.name} ${player.current} ${player.switching ? 1 : 0}`;
        if (now !== last) changes.push(`${frame} ${now}`);
        last = now;
        const pose = poses.get(frame);
        if (pose) {
          skeleton.computeSkin(player.pose, world, skin);
          const worst = pose.reduce((most, value, i) => Math.max(most, Math.abs(value - (skin[i] ?? NaN))), 0);
          expect(worst, `seed ${expected.seed}, frame ${frame}: pose`).toBeLessThan(1e-4);
          posesChecked++;
        }
      }
      expect(changes, `seed ${expected.seed}`).toEqual(expected.changes);
    }
    expect(posesChecked).toBeGreaterThan(10);
    expect(new Set(walks.flatMap((w) => w.changes.map((c) => c.split(" ")[1])))).toContain("switch-to-bow"); // there and back
  });
});
