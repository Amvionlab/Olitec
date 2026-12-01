"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { TrackballControls } from "three/examples/jsm/controls/TrackballControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  Layers,
  Info,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { cn } from "@/lib/cn";

export interface Product3DViewerProps {
  category: string;
  name: string;
  modelNumber?: string;
  batteryVariant?: "wall" | "stack";
  className?: string;
  height?: string | number;
  autoRotateInit?: boolean;
  showHotspots?: boolean;
  simpleGifMode?: boolean;
}

interface Hotspot {
  id: string;
  title: string;
  desc: string;
  pos: [number, number, number];
}

export function Product3DViewer({
  category,
  name,
  modelNumber,
  batteryVariant,
  className,
  height = "460px",
  autoRotateInit = false, // Not animated: stationary front-three-quarter view by default
  showHotspots = true,
  simpleGifMode = false,
}: Product3DViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlsRef = useRef<TrackballControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const autoRotateRef = useRef<boolean>(autoRotateInit);

  const catLower = category.toLowerCase();
  const isBatteryModel =
    catLower.includes("battery") ||
    catLower.includes("storage") ||
    name.toLowerCase().includes("battery") ||
    name.toLowerCase().includes("olb") ||
    (modelNumber ? modelNumber.toLowerCase().includes("olb") : false);

  const isStackVariant =
    batteryVariant === "stack" ||
    (!batteryVariant &&
      /stack|5\.12r|rack|multi|bank/i.test(`${name} ${modelNumber || ""}`));

  // Canonical camera angle for inverter vs battery (wall / stack)
  const initialCamPos = useRef<[number, number, number]>(
    isBatteryModel
      ? isStackVariant
        ? [1.28, 0.48, 2.28]
        : [1.18, 0.39, 2.18]
      : [-1.34, 0.44, 2.38]
  );

  // Sync camera position if variant changes
  useEffect(() => {
    const nextPos: [number, number, number] = isBatteryModel
      ? isStackVariant
        ? [1.28, 0.48, 2.28]
        : [1.18, 0.39, 2.18]
      : [-1.34, 0.44, 2.38];
    initialCamPos.current = nextPos;
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.up.set(0, 1, 0);
      cameraRef.current.position.set(...nextPos);
      if (modelGroupRef.current) modelGroupRef.current.rotation.set(0, 0, 0);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [isBatteryModel, isStackVariant]);

  const [loading, setLoading] = useState(true);
  const [autoRotate, setAutoRotate] = useState(autoRotateInit);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<Hotspot | null>(null);
  const [showHelper, setShowHelper] = useState(true);
  const [webGlError, setWebGlError] = useState(false);

  // Generate category-specific hotspots
  const hotspots: Hotspot[] = (() => {
    const cat = category.toLowerCase();
    if (isBatteryModel) {
      return [
        { id: "bms", title: "Smart BMS", desc: "Active cell balancing & thermal management", pos: [0.35, 0.1, 0.45] },
        { id: "terminals", title: "Dual Terminals", desc: "High-amp brass positive & negative lugs", pos: [-0.35, 0.15, 0.45] },
        { id: "display", title: "SOC Indicator", desc: "Real-time LED state-of-charge readout", pos: [0, 0.15, 0.52] },
      ];
    }
    if (cat.includes("inverter")) {
      return [
        { id: "heatsink", title: "Anodized Fins", desc: "Fanless silent convection cooling (<35 dB)", pos: [0, 0.25, -0.2] },
        { id: "oled", title: "OLED Interface", desc: "Color system metrics & power flow status", pos: [0, 0.35, 0.22] },
        { id: "switch", title: "DC Isolator", desc: "Integrated safety disconnect switch", pos: [-0.3, -0.3, 0.2] },
      ];
    }
    if (cat.includes("water") || cat.includes("purifier")) {
      return [
        { id: "uv", title: "UV-C Chamber", desc: "99.99% viral & microbial inactivation", pos: [0, 0.2, 0.2] },
        { id: "tank", title: "8L Food-grade Tank", desc: "BPA-free sealed antimicrobial reservoir", pos: [0, -0.1, 0.15] },
      ];
    }
    return [
      { id: "core", title: "Olitec Core Engine", desc: "Precision-engineered industrial grade components", pos: [0, 0.1, 0.2] },
      { id: "enclosure", title: "Rugged Casing", desc: "High-durability impact resistant exterior", pos: [0.25, -0.1, 0.2] },
    ];
  })();

  useEffect(() => {
    const container = containerRef.current;
    const canvasWrap = canvasWrapRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const stageEl = canvasWrap || container;
    let isMounted = true;
    let width = stageEl.clientWidth || container.clientWidth || 600;
    let h = stageEl.clientHeight || (typeof height === "number" ? height : 400) || 400;

    // 1. Scene
    const scene = new THREE.Scene();

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(38, width / h, 0.1, 100);
    camera.position.set(...initialCamPos.current);
    cameraRef.current = camera;

    // 3. Renderer (Protected against WebGL context exhaustion)
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "default",
      });
    } catch (e) {
      console.warn("Could not create WebGL context:", e);
      setWebGlError(true);
      setLoading(false);
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      console.warn("WebGL context lost.");
      setWebGlError(true);
      setLoading(false);
    };
    canvas.addEventListener("webglcontextlost", handleContextLost, false);

    renderer.setSize(width, h, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    // High-contrast dark studio room with bright softbox strips so metallic surfaces reflect crisp gradients instead of flat grey/white
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x3a4354);

    const studioGeos: THREE.BufferGeometry[] = [];
    const studioMats: THREE.Material[] = [];
    const addSoftbox = (
      colorHex: number,
      intensity: number,
      size: [number, number, number],
      pos: [number, number, number],
      lookAt: [number, number, number] = [0, 0, 0],
    ) => {
      const geo = new THREE.BoxGeometry(...size);
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: intensity,
        roughness: 0.4,
      });
      const panel = new THREE.Mesh(geo, mat);
      panel.position.set(...pos);
      panel.lookAt(...lookAt);
      envScene.add(panel);
      studioGeos.push(geo);
      studioMats.push(mat);
    };

    // Overhead main studio softbox
    addSoftbox(0xffffff, 5.2, [10, 0.4, 8], [0, 7.5, 1.5]);
    // Key side-front softbox (creates crisp metallic bevel highlight)
    addSoftbox(0xfffaf0, 4.4, [5, 7, 0.4], [6.5, 3.2, 5.5]);
    // Left cool reflector strip (illuminates rear aluminum heatsink & mounting brackets cleanly)
    addSoftbox(0xe2edff, 4.2, [5.5, 7, 0.4], [-7.2, 2.8, 3.2]);
    // Rear side strips so aluminum cooling fins & back flanges catch bright silver metallic gradients
    addSoftbox(0xf1f5f9, 3.6, [6, 5, 0.4], [-4.5, 4.5, -6.5]);
    addSoftbox(0xf8fafc, 3.6, [6, 5, 0.4], [5.5, 2.5, -6.5]);
    // Lower studio bounce card so underside ports, feet & connectors stay well illuminated
    addSoftbox(0xdbe2ec, 3.0, [12, 0.4, 10], [0, -6.5, 0.5]);

    const envRenderTarget = pmremGenerator.fromScene(envScene, 0.025);
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = 0.88;

    // 4. TrackballControls — unrestricted 360-degree spherical rotation (front/back + top-to-bottom)
    const controls = new TrackballControls(camera, renderer.domElement);
    controls.rotateSpeed = 1.15;
    controls.zoomSpeed = 0.75;
    controls.panSpeed = 0.5;
    controls.staticMoving = false;
    controls.dynamicDampingFactor = 0.06;
    controls.minDistance = 0.75;
    controls.maxDistance = 6.0;
    controls.noZoom = simpleGifMode; // Disable zoom in card mode so page scrolls naturally
    controls.noPan = simpleGifMode;
    controls.noRotate = false;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    // Hide helper banner once user drags
    controls.addEventListener("start", () => {
      setShowHelper(false);
    });

    // 5. Studio Lighting (Crisp key/fill/rim + biased shadow map with zero diagonal shadow acne)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.28);
    scene.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.52);
    scene.add(hemiLight);

    const dirLight1 = new THREE.DirectionalLight(0xfffaf2, 1.75);
    dirLight1.position.set(3.6, 4.4, 2.6);
    dirLight1.castShadow = true;
    dirLight1.shadow.mapSize.width = 2048;
    dirLight1.shadow.mapSize.height = 2048;
    dirLight1.shadow.bias = -0.002;
    dirLight1.shadow.normalBias = 0.045;
    scene.add(dirLight1);

    // Front-left fill light to highlight side brackets & anodized aluminum fins
    const keyCamLight = new THREE.DirectionalLight(0xeef4ff, 1.1);
    keyCamLight.position.set(-3.8, 2.6, 2.2);
    scene.add(keyCamLight);

    // Bottom bounce light so feet & bottom connectors are well lit from underneath
    const bottomLight = new THREE.DirectionalLight(0xe2e8f0, 0.85);
    bottomLight.position.set(0, -3.5, 0.5);
    scene.add(bottomLight);

    // Rear cool fill so back heatsink, brackets & vents are bright when orbited 180 deg
    const rearFillLight = new THREE.DirectionalLight(0xf1f5f9, 0.8);
    rearFillLight.position.set(2.6, 1.4, -3.8);
    scene.add(rearFillLight);

    // Warm rim light catching back metallic flanges & fins
    const rimLight = new THREE.DirectionalLight(0xf99f1e, 0.95);
    rimLight.position.set(-2.4, 3.0, -3.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xe2ecff, 0.42);
    fillLight.position.set(0.8, 0.3, 3.8);
    scene.add(fillLight);

    // Subtle directional brushed-metal texture map + crisp OLED inverter console display
    const disposableTextures: THREE.Texture[] = [];

    function createBrushedMap(): THREE.CanvasTexture {
      const texCanvas = document.createElement("canvas");
      texCanvas.width = 256;
      texCanvas.height = 256;
      const ctx = texCanvas.getContext("2d");
      if (ctx) {
        const img = ctx.createImageData(256, 256);
        const d = img.data;
        let seed = 1337;
        const nextRand = () => {
          seed = (seed * 16807) % 2147483647;
          return (seed - 1) / 2147483646;
        };
        for (let y = 0; y < 256; y++) {
          const rowBias = (nextRand() - 0.5) * 12;
          for (let x = 0; x < 256; x++) {
            const fine = (nextRand() - 0.5) * 6;
            const v = Math.max(195, Math.min(255, Math.round(228 + rowBias + fine)));
            const idx = (y * 256 + x) * 4;
            d[idx] = v;
            d[idx + 1] = v;
            d[idx + 2] = v;
            d[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
      const tex = new THREE.CanvasTexture(texCanvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 3);
      disposableTextures.push(tex);
      return tex;
    }

    function createInverterConsoleTexture(): THREE.CanvasTexture {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Dark charcoal matte glass faceplate background
        ctx.fillStyle = "#26292e";
        ctx.fillRect(0, 0, 1024, 1024);

        // Top 4 status LEDs: DC, AC, Normal, Alarm
        const leds = [
          { label: "DC", x: 185, color: "#4ade80" },
          { label: "AC", x: 395, color: "#4ade80" },
          { label: "Normal", x: 610, color: "#4ade80" },
          { label: "Alarm", x: 830, color: "#4ade80" },
        ];
        ctx.textAlign = "center";
        ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
        for (const led of leds) {
          const grad = ctx.createRadialGradient(led.x, 78, 4, led.x, 78, 28);
          grad.addColorStop(0, "#bbf7d0");
          grad.addColorStop(0.5, led.color);
          grad.addColorStop(1, "rgba(74,222,128,0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(led.x, 78, 28, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = led.color;
          ctx.beginPath();
          ctx.arc(led.x, 78, 12, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#e5e7eb";
          ctx.fillText(led.label, led.x, 146);
        }

        // Inner deep-black OLED window
        const lx = 58, ly = 185, lw = 908, lh = 635;
        ctx.fillStyle = "#080b10";
        ctx.beginPath();
        ctx.roundRect(lx, ly, lw, lh, 18);
        ctx.fill();
        ctx.strokeStyle = "#3f444e";
        ctx.lineWidth = 3;
        ctx.stroke();

        // OLED top status bar
        ctx.fillStyle = "#f3f4f6";
        ctx.textAlign = "left";
        ctx.font = "bold 30px system-ui, -apple-system, sans-serif";
        ctx.fillText("OLITEC", lx + 26, ly + 46);
        ctx.textAlign = "center";
        ctx.font = "600 24px system-ui, -apple-system, sans-serif";
        ctx.fillStyle = "#d1d5db";
        ctx.fillText("11/11/2026  12:12:00", lx + lw / 2 + 20, ly + 44);

        // Status indicators top-right inside OLED
        ctx.fillStyle = "#f9fafb";
        ctx.beginPath();
        ctx.arc(lx + lw - 72, ly + 36, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e5e7eb";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(lx + lw - 38, ly + 36, 9, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle OLED top bar divider
        ctx.strokeStyle = "#242933";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx + 18, ly + 66);
        ctx.lineTo(lx + lw - 18, ly + 66);
        ctx.stroke();

        // Power flow connecting lines
        const cx = lx + lw / 2;
        const cy = ly + 345;
        ctx.strokeStyle = "#e5e7eb";
        ctx.lineWidth = 5;
        ctx.lineJoin = "round";
        ctx.beginPath();
        // PV (top-left) -> Inverter
        ctx.moveTo(lx + 215, ly + 175);
        ctx.lineTo(cx - 85, ly + 175);
        ctx.lineTo(cx - 85, cy - 18);
        ctx.lineTo(cx - 42, cy - 18);
        // Battery (bottom-left) -> Inverter
        ctx.moveTo(lx + 215, cy + 165);
        ctx.lineTo(cx - 85, cy + 165);
        ctx.lineTo(cx - 85, cy + 18);
        ctx.lineTo(cx - 42, cy + 18);
        // Inverter -> Grid (top-right)
        ctx.moveTo(cx + 42, cy - 18);
        ctx.lineTo(cx + 85, cy - 18);
        ctx.lineTo(cx + 85, ly + 175);
        ctx.lineTo(lx + lw - 215, ly + 175);
        // Inverter -> Home (bottom-right)
        ctx.moveTo(cx + 42, cy + 18);
        ctx.lineTo(cx + 85, cy + 18);
        ctx.lineTo(cx + 85, cy + 165);
        ctx.lineTo(lx + lw - 215, cy + 165);
        // Generator (bottom-center) -> Inverter
        ctx.moveTo(cx, cy + 145);
        ctx.lineTo(cx, cy + 42);
        ctx.stroke();

        // Center Inverter node
        ctx.fillStyle = "#111827";
        ctx.strokeStyle = "#f9fafb";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(cx - 42, cy - 42, 84, 84, 10);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 28, cy + 28);
        ctx.lineTo(cx + 28, cy - 28);
        ctx.stroke();

        // Top-left Solar PV Array icon
        const px = lx + 145, py = ly + 175;
        ctx.strokeStyle = "#f3f4f6";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px - 36, py + 24);
        ctx.lineTo(px + 36, py + 24);
        ctx.lineTo(px + 22, py - 24);
        ctx.lineTo(px - 22, py - 24);
        ctx.closePath();
        ctx.moveTo(px, py - 24);
        ctx.lineTo(px, py + 24);
        ctx.moveTo(px - 29, py);
        ctx.lineTo(px + 29, py);
        ctx.stroke();

        // Bottom-left Battery SOC icon (glowing green)
        const bx = lx + 145, by = cy + 165;
        ctx.strokeStyle = "#f3f4f6";
        ctx.lineWidth = 4;
        ctx.strokeRect(bx - 36, by - 22, 66, 44);
        ctx.fillStyle = "#f3f4f6";
        ctx.fillRect(bx + 30, by - 10, 8, 20);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(bx - 30, by - 16, 36, 32);

        // Top-right Grid pylon icon
        const gx = lx + lw - 145, gy = ly + 175;
        ctx.strokeStyle = "#f3f4f6";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(gx - 22, gy + 30);
        ctx.lineTo(gx, gy - 34);
        ctx.lineTo(gx + 22, gy + 30);
        ctx.moveTo(gx - 30, gy - 12);
        ctx.lineTo(gx + 30, gy - 12);
        ctx.moveTo(gx - 22, gy + 10);
        ctx.lineTo(gx + 22, gy + 10);
        ctx.stroke();

        // Bottom-right Home load icon
        const hx = lx + lw - 145, hy = cy + 165;
        ctx.strokeStyle = "#f3f4f6";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(hx - 34, hy - 4);
        ctx.lineTo(hx, hy - 34);
        ctx.lineTo(hx + 34, hy - 4);
        ctx.moveTo(hx - 24, hy - 12);
        ctx.lineTo(hx - 24, hy + 28);
        ctx.lineTo(hx + 24, hy + 28);
        ctx.lineTo(hx + 24, hy - 12);
        ctx.stroke();

        // Bottom-center Generator / Grid module icon
        const gex = cx, gey = cy + 175;
        ctx.strokeStyle = "#f3f4f6";
        ctx.lineWidth = 4;
        ctx.strokeRect(gex - 28, gey - 22, 56, 44);
        ctx.beginPath();
        ctx.arc(gex, gey, 12, 0, Math.PI * 2);
        ctx.stroke();

        // Bottom 5 white touch navigation icons: Back, Left, Up, Down, Confirm
        ctx.strokeStyle = "#f8fafc";
        ctx.fillStyle = "#f8fafc";
        ctx.lineWidth = 6;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const byIcons = 922;

        // 1: Return arrow
        const x1 = 175;
        ctx.beginPath();
        ctx.moveTo(x1 + 22, byIcons - 12);
        ctx.lineTo(x1 - 12, byIcons - 12);
        ctx.arc(x1 + 14, byIcons + 4, 16, -Math.PI / 2, Math.PI / 2, false);
        ctx.lineTo(x1 - 16, byIcons + 20);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x1 - 2, byIcons - 24);
        ctx.lineTo(x1 - 16, byIcons - 12);
        ctx.lineTo(x1 - 2, byIcons);
        ctx.stroke();

        // 2: Chevron Left
        const x2 = 340;
        ctx.beginPath();
        ctx.moveTo(x2 + 10, byIcons - 22);
        ctx.lineTo(x2 - 12, byIcons);
        ctx.lineTo(x2 + 10, byIcons + 22);
        ctx.stroke();

        // 3: Chevron Up
        const x3 = 512;
        ctx.beginPath();
        ctx.moveTo(x3 - 22, byIcons + 10);
        ctx.lineTo(x3, byIcons - 12);
        ctx.lineTo(x3 + 22, byIcons + 10);
        ctx.stroke();

        // 4: Chevron Down
        const x4 = 684;
        ctx.beginPath();
        ctx.moveTo(x4 - 22, byIcons - 10);
        ctx.lineTo(x4, byIcons + 12);
        ctx.lineTo(x4 + 22, byIcons - 10);
        ctx.stroke();

        // 5: Confirm checkmark inside circle
        const x5 = 849;
        ctx.beginPath();
        ctx.arc(x5, byIcons, 28, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x5 - 12, byIcons);
        ctx.lineTo(x5 - 3, byIcons + 10);
        ctx.lineTo(x5 + 14, byIcons - 10);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.anisotropy = 8;
      disposableTextures.push(tex);
      return tex;
    }

    const brushedMap = createBrushedMap();
    const consoleTexture = createInverterConsoleTexture();

    function ensureTriplanarUVs(geom: THREE.BufferGeometry, uvScale: number) {
      if (geom.attributes.uv) return;
      const pos = geom.attributes.position;
      if (!pos) return;
      if (!geom.attributes.normal) geom.computeVertexNormals();
      const norm = geom.attributes.normal;
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i) * uvScale;
        const py = pos.getY(i) * uvScale;
        const pz = pos.getZ(i) * uvScale;
        const nx = norm ? Math.abs(norm.getX(i)) : 0;
        const ny = norm ? Math.abs(norm.getY(i)) : 0;
        const nz = norm ? Math.abs(norm.getZ(i)) : 1;
        if (nx >= ny && nx >= nz) {
          uvs[i * 2] = pz;
          uvs[i * 2 + 1] = py;
        } else if (ny >= nx && ny >= nz) {
          uvs[i * 2] = px;
          uvs[i * 2 + 1] = pz;
        } else {
          uvs[i * 2] = px;
          uvs[i * 2 + 1] = py;
        }
      }
      geom.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    }

    function calibrateMetallicMaterial(raw: THREE.Material): THREE.Material {
      const mName = (raw.name || "").trim();
      const std = raw as THREE.MeshStandardMaterial;
      const baseColor = std.color ? std.color.clone() : new THREE.Color(0xd8dde4);

      const makePhysical = (opts: THREE.MeshPhysicalMaterialParameters) => {
        const mat = new THREE.MeshPhysicalMaterial({
          name: mName,
          side: THREE.DoubleSide,
          ...opts,
        });
        raw.dispose();
        return mat;
      };

      // Chrome screws / stainless steel brackets & cooling fins
      if (/stainless|chrome/i.test(mName)) {
        const isChrome = /chrome/i.test(mName);
        return makePhysical({
          color: isChrome ? new THREE.Color(0xe6ebf2) : new THREE.Color(0xcfd5df),
          metalness: isChrome ? 0.98 : 0.95,
          roughness: isChrome ? 0.12 : 0.2,
          ...(isChrome ? {} : { roughnessMap: brushedMap }),
          envMapIntensity: 1.6,
        });
      }

      // Brushed aluminum sheet & galvanized zinc steel mounts/frames (bright anodized silver)
      if (/aluminium|aluminum|zinc/i.test(mName)) {
        return makePhysical({
          color: /zinc/i.test(mName) ? new THREE.Color(0xc2c9d4) : new THREE.Color(0xd2d8e0),
          metalness: 0.78,
          roughness: 0.28,
          roughnessMap: brushedMap,
          envMapIntensity: 1.45,
        });
      }

      // Plated gold / brass terminal contacts
      if (/gold/i.test(mName)) {
        return makePhysical({
          color: baseColor,
          metalness: 0.96,
          roughness: 0.16,
          envMapIntensity: 1.5,
        });
      }

      // Powder-coated metallic chassis enclosure (bright satin off-white steel with subtle bevel highlights)
      if (/white_body|ral9003|^Material$/i.test(mName)) {
        return makePhysical({
          color: new THREE.Color(0xe6eaef),
          metalness: 0.28,
          roughness: 0.28,
          clearcoat: 0.52,
          clearcoatRoughness: 0.18,
          envMapIntensity: 1.3,
        });
      }

      // Rotary DC switch knob (matte dark textured polymer; GLB omits baseColor)
      if (/knob/i.test(mName)) {
        return makePhysical({
          color: new THREE.Color(0x16191e),
          metalness: 0.05,
          roughness: 0.56,
          envMapIntensity: 0.8,
        });
      }

      // Dark charcoal anodized display surround bezel matching the console face
      if (/grey_plastic|mat_12/i.test(mName)) {
        return makePhysical({
          color: new THREE.Color(0x282c32),
          metalness: 0.35,
          roughness: 0.32,
          envMapIntensity: 1.15,
        });
      }

      // Brand logos (crisp silk-screened industrial ink)
      if (/logo/i.test(mName)) {
        return makePhysical({
          color: baseColor.clone().multiplyScalar(0.9),
          metalness: 0.05,
          roughness: 0.3,
          clearcoat: 0.15,
          clearcoatRoughness: 0.22,
          envMapIntensity: 0.75,
        });
      }

      // OLED Console Screen with DC/AC/Normal/Alarm LEDs, solar power-flow diagram & bottom touch keys
      if (mName === "Material.001") {
        return makePhysical({
          map: consoleTexture,
          emissiveMap: consoleTexture,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.72,
          metalness: 0.08,
          roughness: 0.14,
          clearcoat: 0.95,
          clearcoatRoughness: 0.06,
          envMapIntensity: 1.4,
        });
      }

      // Accent orange trim (`mat_6`)
      if (mName === "mat_6") {
        return makePhysical({
          color: baseColor,
          metalness: 0.6,
          roughness: 0.22,
          clearcoat: 0.45,
          clearcoatRoughness: 0.18,
          envMapIntensity: 1.3,
        });
      }

      // Default satin engineering plastics, seals, inks, PCB
      std.side = THREE.DoubleSide;
      std.envMapIntensity = 0.85;
      if (std.roughness > 0.75) std.roughness = 0.45;
      return std;
    }

    // 6. Build or Load Model
    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    async function loadGlbIntoGroup(
      urls: string[],
      maxSize: number,
      postRotation?: THREE.Quaternion
    ) {
      const loader = new GLTFLoader();
      let gltf;
      let lastErr;
      for (const url of urls) {
        try {
          gltf = await loader.loadAsync(url);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!gltf) throw lastErr ?? new Error("Could not load GLB model");

      const model = gltf.scene;
      const objectsToRemove: THREE.Object3D[] = [];
      model.traverse((child) => {
        const lowerName = child.name.toLowerCase();
        if (
          lowerName.includes("plane") ||
          lowerName.includes("backdrop") ||
          lowerName.includes("studio") ||
          lowerName.includes("camera") ||
          lowerName.includes("light")
        ) {
          objectsToRemove.push(child);
        }
      });
      objectsToRemove.forEach((obj) => {
        if (obj.parent) obj.parent.remove(obj);
      });

      if (postRotation) {
        model.quaternion.premultiply(postRotation);
        model.updateMatrixWorld(true);
      }

      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      const targetScale = maxSize / (maxDim || 1);
      const uvScale = 1.8 / (maxDim || 1);

      model.scale.set(targetScale, targetScale, targetScale);
      model.position.set(-center.x * targetScale, -center.y * targetScale, -center.z * targetScale);

      const calibratedMaterials = new Map<THREE.Material, THREE.Material>();

      model.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
          ensureTriplanarUVs(child.geometry, uvScale);
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material = child.material.map((m) => {
                if (!calibratedMaterials.has(m)) calibratedMaterials.set(m, calibrateMetallicMaterial(m));
                return calibratedMaterials.get(m)!;
              });
            } else {
              const m = child.material;
              if (!calibratedMaterials.has(m)) calibratedMaterials.set(m, calibrateMetallicMaterial(m));
              child.material = calibratedMaterials.get(m)!;
            }
          }
        }
      });

      modelGroup.add(model);
    }

    async function loadOrBuildModel() {
      const catLower = category.toLowerCase();
      const nameLower = name.toLowerCase();
      const isThreePhase =
        nameLower.includes("three") ||
        nameLower.includes("3h") ||
        (modelNumber ? modelNumber.toLowerCase().includes("3h") : false);

      if (isBatteryModel) {
        try {
          const urls = isStackVariant
            ? ["/models/battery-stack.glb", "/3d/battery-stack.glb"]
            : ["/models/battery-wall.glb", "/3d/battery-wall.glb"];
          // Orient wall-mount battery horizontally like stack so logo and front ports face forward
          const postRotation = isStackVariant
            ? undefined
            : new THREE.Quaternion(0.5, 0.5, 0.5, 0.5);
          await loadGlbIntoGroup(urls, 1.15, postRotation);
          if (isMounted) setLoading(false);
          return;
        } catch (err) {
          console.warn("Could not load battery GLB:", err);
        }
        buildProceduralBattery(modelGroup);
      } else if (catLower.includes("inverter")) {
        try {
          await loadGlbIntoGroup(["/3d/inverter.glb", "/models/inverter.glb"], 1.25);
          if (isMounted) setLoading(false);
          return;
        } catch (err) {
          console.warn("Could not load /models/inverter.glb:", err);
          buildProceduralInverter(modelGroup, isThreePhase);
        }
      } else if (catLower.includes("water") || catLower.includes("purifier")) {
        buildProceduralPurifier(modelGroup);
      } else if (catLower.includes("cooler")) {
        buildProceduralCooler(modelGroup);
      } else if (catLower.includes("fan")) {
        buildProceduralFan(modelGroup);
      } else {
        buildProceduralAppliance(modelGroup);
      }

      if (isMounted) setLoading(false);
    }

    loadOrBuildModel();

    // 7. Animation Loop (frame-rate independent slow showcase spin + smooth damped controls)
    let lastTime = performance.now();
    function animate(now: number) {
      animFrameRef.current = requestAnimationFrame(animate);
      const deltaSec = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (autoRotateRef.current && modelGroupRef.current) {
        modelGroupRef.current.rotation.y += (simpleGifMode ? 0.24 : 0.16) * deltaSec;
      }
      controls.update();
      renderer.render(scene, camera);
    }
    animFrameRef.current = requestAnimationFrame(animate);

    // 8. Resize Handler (measures dedicated canvas stage, not outer frame with docked toolbars)
    const handleResize = () => {
      if (!stageEl || !renderer || !camera) return;
      const nw = stageEl.clientWidth || container.clientWidth;
      const nh = stageEl.clientHeight || (typeof height === "number" ? height : 380);
      if (nw === 0 || nh === 0) return;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
      controls.handleResize();
    };

    window.addEventListener("resize", handleResize);

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(stageEl);

    return () => {
      isMounted = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      resizeObserver.disconnect();
      if (controls) controls.dispose();
      // Dispose meshes, materials, and studio environment resources
      disposableTextures.forEach((t) => t.dispose());
      studioGeos.forEach((g) => g.dispose());
      studioMats.forEach((m) => m.dispose());
      envRenderTarget.dispose();
      pmremGenerator.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else if (obj.material) {
            obj.material.dispose();
          }
        }
      });
     if (renderer) {
  try {
    renderer.dispose();
  } catch (error) {
    console.warn("Renderer cleanup failed:", error);
  }
}
    };
}, [category, name, modelNumber, height, simpleGifMode, isBatteryModel, isStackVariant]);
  // Sync autoRotate ref for TrackballControls animation loop
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  // Wireframe toggle
  useEffect(() => {
    if (!modelGroupRef.current) return;
    modelGroupRef.current.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => (m.wireframe = wireframe));
        } else {
          child.material.wireframe = wireframe;
        }
      }
    });
  }, [wireframe]);

  // Controls actions & all-angles presets
  const applyCameraAngle = useCallback(
    (pos: [number, number, number], up: [number, number, number] = [0, 1, 0]) => {
      if (!controlsRef.current || !cameraRef.current) return;
      setAutoRotate(false);
      autoRotateRef.current = false;
      if (modelGroupRef.current) modelGroupRef.current.rotation.set(0, 0, 0);
      cameraRef.current.up.set(...up);
      cameraRef.current.position.set(...pos);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    },
    [],
  );

  const resetCamera = useCallback(() => {
    if (!controlsRef.current || !cameraRef.current) return;
    if (modelGroupRef.current) modelGroupRef.current.rotation.set(0, 0, 0);
    cameraRef.current.up.set(0, 1, 0);
    cameraRef.current.position.set(...initialCamPos.current);
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  }, []);

  const zoomIn = useCallback(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.multiplyScalar(0.85);
    controlsRef.current.update();
  }, []);

  const zoomOut = useCallback(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.multiplyScalar(1.15);
    controlsRef.current.update();
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const compactModelLabel = modelNumber
    ? modelNumber.includes(",")
      ? `${modelNumber.split(",")[0].trim()} Series`
      : modelNumber
    : null;

  return (
    <div
      ref={containerRef}
      className={cn(
        "group relative overflow-hidden select-none flex flex-col",
        simpleGifMode
          ? "h-full w-full flex-1 bg-transparent"
          : "rounded-[25.528px] border border-[#e6e6e6] bg-gradient-to-b from-[#f9fafb] via-white to-[#f4f5f7]",
        isFullscreen && "fixed inset-0 z-50 rounded-none border-none",
        className,
      )}
      style={{ height: isFullscreen ? "100vh" : typeof height === "number" ? `${height}px` : height }}
    >
      {/* Top Info & Hotspots Header Strip (kept cleanly outside the 3D canvas — never overlaps hardware) */}
      {!simpleGifMode && (compactModelLabel || (showHotspots && hotspots.length > 0)) && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/75 px-3.5 py-2">
          {compactModelLabel ? (
            <div
              title={modelNumber}
              className="inline-flex max-w-[240px] items-center rounded-full border border-slate-200/80 bg-white px-3 py-1 shadow-2xs"
            >
              <span className="truncate text-[11px] font-bold tracking-wide text-brand-600">{compactModelLabel}</span>
            </div>
          ) : (
            <span />
          )}

          {showHotspots && hotspots.length > 0 && (
            <div className="hidden sm:flex items-center gap-1.5">
              {hotspots.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setActiveHotspot(activeHotspot?.id === h.id ? null : h)}
                  className={cn(
                    "text-xs font-semibold px-2.5 py-1 rounded-full transition-all flex items-center gap-1.5 border cursor-pointer",
                    activeHotspot?.id === h.id
                      ? "brand-gradient border-transparent text-black font-bold shadow-xs"
                      : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <Info className="size-3 text-brand-600" />
                  <span>{h.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dedicated Clean 3D Canvas Stage */}
      <div ref={canvasWrapRef} className="relative flex-1 min-h-0 w-full">
        <canvas ref={canvasRef} className="block size-full cursor-grab active:cursor-grabbing outline-none" />

        {/* Fallback image if WebGL context is lost or blocked */}
        {webGlError && (
          <div className="absolute inset-0 flex items-center justify-center p-8 bg-slate-50/50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                category.toLowerCase().includes("battery")
                  ? "/images/products/lfp-battery.svg"
                  : "/images/products/single-phase-inverter.svg"
              }
              alt={name}
              className="max-h-[82%] max-w-[82%] object-contain drop-shadow-[0_16px_28px_rgba(0,0,0,0.14)]"
            />
          </div>
        )}

        {/* Loading overlay */}
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm transition-opacity">
            <div className="size-12 rounded-full border-4 border-brand-200 border-t-brand-500 animate-spin" />
            <p className="mt-4 font-sans text-sm font-semibold text-slate-700">Loading 3D Hardware Model...</p>
          </div>
        )}

        {/* Interactive Hotspot Tooltip */}
        {!simpleGifMode && activeHotspot && (
          <div className="absolute bottom-3 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-xs z-20 animate-fade-in rounded-[16px] border border-[#e6e6e6] bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-brand-500 shrink-0" />
                <p className="text-sm font-bold text-black">{activeHotspot.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveHotspot(null)}
                className="text-xs font-bold text-muted hover:text-black"
              >
                ✕
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{activeHotspot.desc}</p>
          </div>
        )}
      </div>

      {/* Bottom Docked Controls Bar - Below the 3D Stage so it never overlaps the model */}
      {!simpleGifMode && (
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-3 py-2">
          {/* Quick 360-degree Side / Top / Bottom Angle Presets */}
          <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-slate-200/80 bg-white px-1.5 py-1 shadow-2xs">
            {(
              [
                { label: "3D", pos: initialCamPos.current, up: [0, 1, 0] },
                { label: "Front", pos: [0, 0, 2.55], up: [0, 1, 0] },
                { label: "Back", pos: [0, 0, -2.55], up: [0, 1, 0] },
                { label: "Left", pos: [-2.55, 0, 0], up: [0, 1, 0] },
                { label: "Right", pos: [2.55, 0, 0], up: [0, 1, 0] },
                { label: "Top", pos: [0, 2.55, 0], up: [0, 0, -1] },
                { label: "Bottom", pos: [0, -2.55, 0], up: [0, 0, 1] },
              ] as const
            ).map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyCameraAngle([...preset.pos], [...preset.up])}
                title={`View ${preset.label}`}
                className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 hover:text-black transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1 rounded-full border border-slate-200/80 bg-white p-1 shadow-2xs">
            {/* Auto Rotate Toggle */}
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              title={autoRotate ? "Pause auto-rotation" : "Start auto-rotation"}
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                autoRotate ? "bg-brand-50 text-brand-600" : "text-slate-700 hover:bg-slate-100",
              )}
            >
              {autoRotate ? <Pause className="size-3.5" /> : <Play className="size-3.5 ml-0.5" />}
            </button>

            {/* Zoom In */}
            <button
              type="button"
              onClick={zoomIn}
              title="Zoom In"
              className="flex size-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <ZoomIn className="size-3.5" />
            </button>

            {/* Zoom Out */}
            <button
              type="button"
              onClick={zoomOut}
              title="Zoom Out"
              className="flex size-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <ZoomOut className="size-3.5" />
            </button>

            {/* Reset Camera */}
            <button
              type="button"
              onClick={resetCamera}
              title="Reset camera view"
              className="flex size-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="size-3.5" />
            </button>

            {/* Wireframe toggle */}
            <button
              type="button"
              onClick={() => setWireframe((prev) => !prev)}
              title={wireframe ? "Realistic Shading" : "Wireframe CAD Mode"}
              className={cn(
                "flex size-8 items-center justify-center rounded-full transition-colors cursor-pointer",
                wireframe ? "bg-brand-50 text-brand-600" : "text-slate-700 hover:bg-slate-100",
              )}
            >
              <Layers className="size-3.5" />
            </button>

            <div className="h-4 w-px bg-slate-200" />

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen" : "Fullscreen View"}
              className="flex size-8 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ====================================================================
 * Procedural High-Fidelity 3D Hardware Model Builders & Helpers
 * ==================================================================== */

function addBatteryDetails(group: THREE.Group) {
  // Add illuminated green LED bar
  const ledGeo = new THREE.BoxGeometry(0.12, 0.015, 0.01);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x44ab48 });
  const led = new THREE.Mesh(ledGeo, ledMat);
  led.position.set(0, 0.08, 0.46);
  group.add(led);

  // Olitec front brand plate
  const plateGeo = new THREE.BoxGeometry(0.2, 0.04, 0.005);
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xf99f1e,
    metalness: 0.3,
    roughness: 0.3,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(-0.25, 0.08, 0.46);
  group.add(plate);
}

function createInverterTexture(isThreePhase: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Deep dark display background
  ctx.fillStyle = "#090E1A";
  ctx.fillRect(0, 0, 512, 768);

  // Subtle gloss sheen
  const grad = ctx.createLinearGradient(0, 0, 512, 768);
  grad.addColorStop(0, "rgba(255, 255, 255, 0.09)");
  grad.addColorStop(0.3, "rgba(255, 255, 255, 0.02)");
  grad.addColorStop(0.7, "rgba(0, 0, 0, 0.1)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.35)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 768);

  // "OLITEC" Brand Text on upper face
  ctx.fillStyle = "#F99F1E";
  ctx.font = "bold 38px 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("OLITEC", 256, 110);

  // Center display circular glow
  const cx = 256;
  const cy = 380;

  // Outer dark circle
  ctx.beginPath();
  ctx.arc(cx, cy, 146, 0, Math.PI * 2);
  ctx.fillStyle = "#04070E";
  ctx.fill();

  // Olitec Signature Glowing Halo Ring
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.lineWidth = 22;
  ctx.strokeStyle = "#F99F1E";
  ctx.shadowColor = "#F99F1E";
  ctx.shadowBlur = 28;
  ctx.stroke();

  // Fine inner accent ring
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(cx, cy, 112, 0, Math.PI * 2);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#FDBA74";
  ctx.stroke();

  // Center dark core
  ctx.beginPath();
  ctx.arc(cx, cy, 110, 0, Math.PI * 2);
  ctx.fillStyle = "#070B14";
  ctx.fill();

  // Status Indicator Dots at bottom of front face
  ctx.shadowBlur = 0;
  const dotCount = isThreePhase ? 5 : 4;
  const startX = isThreePhase ? 128 : 156;
  const step = isThreePhase ? 64 : 66;
  const dotY = 650;

  for (let i = 0; i < dotCount; i++) {
    const x = startX + i * step;
    ctx.beginPath();
    ctx.arc(x, dotY, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#1E293B";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#334155";
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createBatteryTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Clean satin white/light grey faceplate
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, 1024, 512);

  // Beveled border
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 1000, 488);

  // Top-left "OLITEC" Logo
  ctx.fillStyle = "#F99F1E";
  ctx.font = "bold 46px 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("OLITEC", 90, 115);

  // Top-right 5 Segmented Green Battery LEDs
  const ledStartX = 710;
  const ledY = 115;
  const segW = 36;
  const segH = 22;
  const segGap = 14;

  for (let i = 0; i < 5; i++) {
    const x = ledStartX + i * (segW + segGap);
    ctx.beginPath();
    ctx.roundRect(x, ledY - segH / 2, segW, segH, 6);
    ctx.fillStyle = "#22C55E";
    ctx.shadowColor = "#22C55E";
    ctx.shadowBlur = 14;
    ctx.fill();
  }

  // Center Recessed Specification Plate
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.roundRect(80, 255, 864, 130, 18);
  ctx.fillStyle = "#EDF2F7";
  ctx.fill();
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Ratings text
  ctx.fillStyle = "#334155";
  ctx.font = "bold 36px 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("51.2 V   ·   100 Ah   ·   LiFePO₄", 512, 320);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function buildProceduralBattery(group: THREE.Group) {
  const batteryGroup = new THREE.Group();
  const width = 1.48;
  const height = 0.74;
  const depth = 0.80;

  // 1. Main Technical Enclosure Body
  const chassisGeo = new THREE.BoxGeometry(width, height, depth);
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.35,
  });
  const chassis = new THREE.Mesh(chassisGeo, chassisMat);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  batteryGroup.add(chassis);

  // 2. Front Fascia Plate
  const frontGeo = new THREE.BoxGeometry(width * 0.98, height * 0.96, 0.04);
  const frontMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.15,
    roughness: 0.3,
  });
  const front = new THREE.Mesh(frontGeo, frontMat);
  front.position.set(0, 0, depth / 2 + 0.02);
  front.castShadow = true;
  batteryGroup.add(front);

  // 3. Front Faceplate Graphics Texture
  const faceGeo = new THREE.PlaneGeometry(width * 0.96, height * 0.94);
  const faceTexture = createBatteryTexture();
  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTexture,
    metalness: 0.2,
    roughness: 0.25,
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.position.set(0, 0, depth / 2 + 0.042);
  batteryGroup.add(faceMesh);

  // 4. Physical 3D Glowing Green LED segments
  const ledStartX = 0.28;
  const ledY = 0.17;
  for (let i = 0; i < 5; i++) {
    const ledGeo = new THREE.BoxGeometry(0.045, 0.025, 0.015);
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(ledStartX + i * 0.065, ledY, depth / 2 + 0.048);
    batteryGroup.add(led);
  }

  // 5. Heavy-duty Dual Terminals (Red Positive & Black Negative)
  const termPosGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.06, 24);
  const termPosMat = new THREE.MeshStandardMaterial({ color: 0xd91b1b, metalness: 0.6, roughness: 0.2 });
  const termPos = new THREE.Mesh(termPosGeo, termPosMat);
  termPos.rotation.x = Math.PI / 2;
  termPos.position.set(-0.48, -0.18, depth / 2 + 0.06);
  batteryGroup.add(termPos);

  const termNegGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.06, 24);
  const termNegMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.2 });
  const termNeg = new THREE.Mesh(termNegGeo, termNegMat);
  termNeg.rotation.x = Math.PI / 2;
  termNeg.position.set(-0.34, -0.18, depth / 2 + 0.06);
  batteryGroup.add(termNeg);

  // 6. Left and Right Heavy-Duty Aluminum Rack Handles
  [-width / 2 + 0.04, width / 2 - 0.04].forEach((x) => {
    const handleGeo = new THREE.CylinderGeometry(0.018, 0.018, height * 0.55, 16);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.2 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(x, 0, depth / 2 + 0.09);
    batteryGroup.add(handle);
  });

  // 7. Dark Bottom Support Feet
  [-width * 0.32, width * 0.32].forEach((x) => {
    const footGeo = new THREE.BoxGeometry(0.18, 0.04, 0.12);
    const footMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(x, -height / 2 - 0.02, 0.05);
    batteryGroup.add(foot);
  });

  // Center and scale to fit card viewport perfectly
  batteryGroup.scale.set(0.76, 0.76, 0.76);
  group.add(batteryGroup);
}

function buildProceduralInverter(group: THREE.Group, isThreePhase: boolean = false) {
  const invGroup = new THREE.Group();
  const width = isThreePhase ? 1.10 : 0.94;
  const height = 1.36;
  const depth = isThreePhase ? 0.32 : 0.28;

  // 1. Main Inverter Body (Sleek Wall-mount Chassis with rounded corners)
  const bodyGeo = new THREE.BoxGeometry(width, height, depth);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    metalness: 0.12,
    roughness: 0.28,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  invGroup.add(body);

  // 2. Rear Anodized Heat Sink Cooling Fins
  const finCount = isThreePhase ? 12 : 10;
  const finSpacing = (height * 0.8) / finCount;
  const finStartY = -(height * 0.4) + finSpacing / 2;

  for (let i = 0; i < finCount; i++) {
    const finY = finStartY + i * finSpacing;
    const finGeo = new THREE.BoxGeometry(width * 0.94, 0.022, 0.08);
    const finMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.35,
    });
    const fin = new THREE.Mesh(finGeo, finMat);
    fin.position.set(0, finY, -depth / 2 - 0.04);
    fin.castShadow = true;
    invGroup.add(fin);
  }

  // 3. Wall mounting bracket
  const bracketGeo = new THREE.BoxGeometry(width * 0.82, 0.06, 0.02);
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 });
  const bracket = new THREE.Mesh(bracketGeo, bracketMat);
  bracket.position.set(0, height * 0.32, -depth / 2 - 0.08);
  invGroup.add(bracket);

  // 4. Front Fascia Glass Plate with High-Definition Screen Texture
  const screenWidth = width * 0.78;
  const screenHeight = height * 0.75;
  const screenGeo = new THREE.PlaneGeometry(screenWidth, screenHeight);
  const screenTexture = createInverterTexture(isThreePhase);
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTexture,
    metalness: 0.25,
    roughness: 0.15,
  });
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, 0.04, depth / 2 + 0.003);
  invGroup.add(screenMesh);

  // 5. 3D Glowing Halo Ring overlay (adds specular 3D depth over the canvas)
  const ringGeo = new THREE.RingGeometry(0.12, 0.15, 48);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xf99f1e,
    emissive: 0xf99f1e,
    emissiveIntensity: 0.45,
    metalness: 0.3,
    roughness: 0.2,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.set(0, 0.04 - 0.02, depth / 2 + 0.006);
  invGroup.add(ring);

  // 6. Bottom AC/DC Connection Bay
  const bayGeo = new THREE.BoxGeometry(width * 0.88, 0.14, depth * 0.82);
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.4 });
  const bay = new THREE.Mesh(bayGeo, bayMat);
  bay.position.set(0, -height / 2 - 0.07, 0);
  bay.castShadow = true;
  invGroup.add(bay);

  // 7. Red DC Disconnect Switch Knob
  const knobGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.05, 24);
  const knobMat = new THREE.MeshStandardMaterial({ color: 0xd91b1b, metalness: 0.4, roughness: 0.3 });
  const knob = new THREE.Mesh(knobGeo, knobMat);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(-width * 0.3, -height / 2 - 0.07, depth * 0.35);
  invGroup.add(knob);

  // Center and scale to fit card viewport perfectly
  invGroup.scale.set(0.76, 0.76, 0.76);
  group.add(invGroup);
}

function buildProceduralPurifier(group: THREE.Group) {
  const pGroup = new THREE.Group();

  // Base / Enclosure
  const bodyGeo = new THREE.CylinderGeometry(0.42, 0.46, 1.15, 36);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0.2 });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  pGroup.add(body);

  // Transparent Water Tank
  const tankGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.45, 32);
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    transmission: 0.85,
    opacity: 1,
    transparent: true,
    roughness: 0.08,
    ior: 1.33,
  });
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.position.set(0, 0.12, 0.08);
  pGroup.add(tank);

  // Chrome Water Spout / Faucet
  const spoutGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.16, 16);
  const spoutMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });
  const spout = new THREE.Mesh(spoutGeo, spoutMat);
  spout.rotation.x = Math.PI / 3;
  spout.position.set(0, -0.22, 0.48);
  pGroup.add(spout);

  // Olitec Brand Trim Band
  const bandGeo = new THREE.CylinderGeometry(0.425, 0.425, 0.04, 36);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xf99f1e, metalness: 0.4, roughness: 0.3 });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.set(0, -0.15, 0);
  pGroup.add(band);

  pGroup.scale.set(0.85, 0.85, 0.85);
  group.add(pGroup);
}

function buildProceduralCooler(group: THREE.Group) {
  const cGroup = new THREE.Group();

  // Main Cooler Cabinet
  const cabGeo = new THREE.BoxGeometry(0.9, 1.3, 0.75);
  const cabMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.1, roughness: 0.3 });
  const cab = new THREE.Mesh(cabGeo, cabMat);
  cab.castShadow = true;
  cGroup.add(cab);

  // Front Air Grill / Louvers
  for (let y = -0.15; y <= 0.35; y += 0.08) {
    const louverGeo = new THREE.BoxGeometry(0.72, 0.025, 0.04);
    const louverMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.2, roughness: 0.5 });
    const louver = new THREE.Mesh(louverGeo, louverMat);
    louver.position.set(0, y, 0.38);
    cGroup.add(louver);
  }

  // Honeycomb Side Pads
  [-0.46, 0.46].forEach((x) => {
    const padGeo = new THREE.BoxGeometry(0.03, 0.8, 0.5);
    const padMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.05, 0);
    cGroup.add(pad);
  });

  // Brand Accent Band
  const bandGeo = new THREE.BoxGeometry(0.92, 0.05, 0.77);
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xf99f1e, metalness: 0.3, roughness: 0.4 });
  const band = new THREE.Mesh(bandGeo, bandMat);
  band.position.set(0, 0.45, 0);
  cGroup.add(band);

  cGroup.scale.set(0.8, 0.8, 0.8);
  group.add(cGroup);
}

function buildProceduralFan(group: THREE.Group) {
  const fGroup = new THREE.Group();

  // Central Motor Hub
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.22, 32);
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.4, roughness: 0.3 });
  const hub = new THREE.Mesh(hubGeo, hubMat);
  hub.castShadow = true;
  fGroup.add(hub);

  // Olitec Center Gold Emblem
  const capGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.03, 32);
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf99f1e, metalness: 0.7, roughness: 0.2 });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = -0.12;
  fGroup.add(cap);

  // 3 Aerodynamic Blades
  for (let i = 0; i < 3; i++) {
    const angle = (i * 2 * Math.PI) / 3;
    const bladeGeo = new THREE.BoxGeometry(0.16, 0.015, 0.9);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.3, roughness: 0.4 });
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(Math.cos(angle) * 0.55, 0.02, Math.sin(angle) * 0.55);
    blade.rotation.y = -angle;
    blade.rotation.x = 0.15; // Pitch angle
    fGroup.add(blade);
  }

  // Downrod & Ceiling Canopy
  const rodGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.5, 16);
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, metalness: 0.8, roughness: 0.2 });
  const rod = new THREE.Mesh(rodGeo, rodMat);
  rod.position.y = 0.36;
  fGroup.add(rod);

  fGroup.scale.set(0.9, 0.9, 0.9);
  group.add(fGroup);
}

function buildProceduralAppliance(group: THREE.Group) {
  const aGroup = new THREE.Group();

  // Heavy duty Motor Base
  const baseGeo = new THREE.CylinderGeometry(0.35, 0.44, 0.65, 32);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0.3 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = -0.25;
  base.castShadow = true;
  aGroup.add(base);

  // Speed Dial Knob
  const knobGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 24);
  const knobMat = new THREE.MeshStandardMaterial({ color: 0xf99f1e, metalness: 0.6, roughness: 0.2 });
  const knob = new THREE.Mesh(knobGeo, knobMat);
  knob.rotation.x = Math.PI / 2;
  knob.position.set(0, -0.25, 0.4);
  aGroup.add(knob);

  // Stainless Steel Jar
  const jarGeo = new THREE.CylinderGeometry(0.28, 0.22, 0.6, 24);
  const jarMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e7, metalness: 0.9, roughness: 0.15 });
  const jar = new THREE.Mesh(jarGeo, jarMat);
  jar.position.y = 0.35;
  jar.castShadow = true;
  aGroup.add(jar);

  // Jar Handle
  const handleGeo = new THREE.TorusGeometry(0.12, 0.02, 12, 24, Math.PI);
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.29, 0.35, 0);
  aGroup.add(handle);

  aGroup.scale.set(0.85, 0.85, 0.85);
  group.add(aGroup);
}
