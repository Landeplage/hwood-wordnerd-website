// Draws the open daily puzzle on /daily/: the board in 3D, turned by dragging, and the rack under
// it. The tiles copy the game's look (its share card shows the same view).

const config = JSON.parse(document.getElementById("daily-config").textContent);
const puzzleElement = document.getElementById("daily-puzzle");
const boardElement = document.getElementById("daily-board");

const TILE_COLORS = { DL: "#46b94f", TL: "#2f8ff0", DW: "#f5a70f", TW: "#e23030" };
const TILE_COLOR = "#c97a30";
const TILE_FONT = '"Nunito", sans-serif';
const FACE_SIZE = 256;

// The angle of the game's own preview.
const VIEW_YAW = (40 * Math.PI) / 180;
const VIEW_PITCH = (24 * Math.PI) / 180;
const MAX_PITCH = (75 * Math.PI) / 180;
const FOV = 26;
const DRAG_RADIANS_PER_PIXEL = 0.009;
const KEY_STEP = Math.PI / 12;

function apiUrl() {
  // A local preview can read another server's puzzle: /daily/?api=http://localhost:3000
  if (["localhost", "127.0.0.1"].includes(location.hostname)) {
    const override = new URLSearchParams(location.search).get("api");
    if (override) return override;
  }
  return config.api;
}

async function fetchPuzzle() {
  const list = new URLSearchParams(location.search).get("w") || "";
  const wordlist = /^[a-z0-9_-]{1,16}$/i.test(list) ? list : config.lang;
  const response = await fetch(
    `${apiUrl()}/api/puzzle/public/today?wordlist=${encodeURIComponent(wordlist)}`,
  );
  const body = await response.json();
  if (!body.ok) throw new Error(body.error);
  return body.puzzle;
}

function showLabels(puzzle) {
  document.getElementById("daily-label").textContent = config.label.replace("[number]", puzzle.number);
  document.getElementById("daily-list-name").textContent =
    config.listNames[puzzle.wordlist_id] || puzzle.wordlist_id;

  // The shared puzzle stays: the browser's language doesn't say which ones a reader can play.
  const switchLink = document.getElementById("daily-list-switch");
  if (!switchLink || puzzle.wordlist_id === config.lang) return;
  const params = new URLSearchParams(location.search);
  params.set("w", config.lang);
  switchLink.href = `?${params}`;
  switchLink.hidden = false;
}

function showRack(rack) {
  const list = document.getElementById("daily-rack");
  for (const tile of rack) {
    const item = document.createElement("li");
    item.className = "daily-tile";
    if (tile.bonus) item.classList.add(`daily-tile--${tile.bonus.toLowerCase()}`);
    if (tile.blank) {
      item.setAttribute("aria-label", config.blank);
    } else {
      for (const [part, text] of [["letter", tile.letter], ["score", tile.score], ["bonus", tile.bonus]]) {
        if (text === null || text === undefined) continue;
        const span = document.createElement("span");
        span.className = `daily-tile-${part}`;
        span.textContent = text;
        item.append(span);
      }
    }
    list.append(item);
  }
}

function drawFace(tile) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = FACE_SIZE;
  const context = canvas.getContext("2d");
  context.fillStyle = TILE_COLORS[tile.bonus] || TILE_COLOR;
  context.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  context.fillStyle = "#fff";
  context.textAlign = "center";
  context.textBaseline = "middle";
  // A blank on the board has a letter but no score.
  context.globalAlpha = tile.blank ? 0.55 : 1;
  context.font = `800 ${FACE_SIZE * 0.62}px ${TILE_FONT}`;
  context.fillText(tile.letter || "", FACE_SIZE * 0.44, FACE_SIZE * 0.52);
  context.globalAlpha = 1;
  if (!tile.blank) {
    context.font = `800 ${FACE_SIZE * 0.24}px ${TILE_FONT}`;
    context.fillText(tile.score, FACE_SIZE * 0.8, FACE_SIZE * 0.8);
  }
  if (tile.bonus) {
    context.font = `800 ${FACE_SIZE * 0.16}px ${TILE_FONT}`;
    context.fillText(tile.bonus, FACE_SIZE * 0.8, FACE_SIZE * 0.2);
  }
  return canvas;
}

async function showBoard(board) {
  const [THREE, { RoundedBoxGeometry }] = await Promise.all([
    import("three"),
    import("three/addons/geometries/RoundedBoxGeometry.js"),
    // A canvas draws with the fallback font if this one hasn't loaded.
    document.fonts.load(`800 64px ${TILE_FONT}`),
  ]);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  boardElement.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  // Lights hang on the camera, so the tiles stay lit as they turn.
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9bc0, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(-3, 5, 4);
  camera.add(key, key.target);
  key.target.position.set(0, 0, -10);

  const cells = Object.entries(board).map(([position, tile]) => ({
    tile,
    position: new THREE.Vector3(...position.split(",").map(Number)),
  }));
  const bounds = new THREE.Box3().setFromPoints(cells.map((cell) => cell.position));
  const center = bounds.getCenter(new THREE.Vector3());

  const geometry = new RoundedBoxGeometry(1, 1, 1, 4, 0.1);
  const materials = new Map();
  for (const { tile, position } of cells) {
    const look = [tile.letter, tile.score, tile.bonus, tile.blank].join("|");
    if (!materials.has(look)) {
      const map = new THREE.CanvasTexture(drawFace(tile));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      materials.set(look, new THREE.MeshStandardMaterial({ map, roughness: 0.45 }));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(look));
    mesh.position.copy(position).sub(center);
    scene.add(mesh);
  }

  // The cylinder the board turns within, so it never leaves the picture or changes size.
  const radius = Math.max(
    ...cells.map(({ position }) => Math.hypot(position.x - center.x, position.z - center.z)),
  ) + 0.72;
  const halfHeight = (bounds.max.y - bounds.min.y) / 2 + 0.55;

  let yaw = VIEW_YAW;
  let pitch = VIEW_PITCH;
  let queued = false;

  function render() {
    queued = false;
    const width = boardElement.clientWidth;
    const height = boardElement.clientHeight;
    if (!width || !height) return;
    // Near enough that the cylinder's rims just fit, whichever side the board is seen from.
    const tan = Math.tan((FOV * Math.PI) / 360);
    const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
    let distance =
      radius / Math.sin(Math.atan(tan * (width / height))) + halfHeight * Math.abs(sin);
    for (const y of [-halfHeight, halfHeight]) {
      for (const z of [-radius, radius]) {
        distance = Math.max(distance, Math.abs(y * cos - z * sin) / tan + z * cos + y * sin);
      }
    }
    camera.aspect = width / height;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * distance,
      Math.sin(pitch) * distance,
      Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  // Only when something changed: an idle page draws nothing.
  function requestRender() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(render);
  }

  function turn(yawBy, pitchBy) {
    yaw += yawBy;
    pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch + pitchBy));
    requestRender();
  }

  // Touch turns it sideways only, since an up or down drag scrolls the page (touch-action).
  let last = null;
  boardElement.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    last = { x: event.clientX, y: event.clientY };
    boardElement.setPointerCapture(event.pointerId);
  });
  boardElement.addEventListener("pointermove", (event) => {
    if (!last || !event.isPrimary) return;
    const pitchBy = event.pointerType === "touch" ? 0 : event.clientY - last.y;
    turn((last.x - event.clientX) * DRAG_RADIANS_PER_PIXEL, pitchBy * DRAG_RADIANS_PER_PIXEL);
    last = { x: event.clientX, y: event.clientY };
  });
  for (const type of ["pointerup", "pointercancel"]) {
    boardElement.addEventListener(type, () => { last = null; });
  }

  boardElement.tabIndex = 0;
  boardElement.addEventListener("keydown", (event) => {
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const step = steps[event.key];
    if (!step) return;
    event.preventDefault();
    turn(step[0] * KEY_STEP, step[1] * KEY_STEP);
  });

  new ResizeObserver(() => {
    renderer.setSize(boardElement.clientWidth, boardElement.clientHeight);
    render();
  }).observe(boardElement);
}

try {
  const puzzle = await fetchPuzzle();
  showLabels(puzzle);
  showRack(puzzle.rack);
  await showBoard(puzzle.board);
  puzzleElement.classList.add("is-ready");
} catch (error) {
  console.warn("Daily puzzle not shown:", error);
  puzzleElement.hidden = true;
}
