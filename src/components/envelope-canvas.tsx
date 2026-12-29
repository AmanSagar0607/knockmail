"use client";

import { useEffect, useRef } from "react";

export function EnvelopeCanvas({ number, title }: { number: string; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    const target = surface?.closest("a") ?? surface?.parentElement;
    if (!surface || !target) return;
    let stopped = false;
    let dispose = () => {};
    import("three").then(T => {
      if (stopped) return;
      const renderer = new T.WebGLRenderer({ canvas: surface, alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      const scene = new T.Scene();
      const camera = new T.PerspectiveCamera(32, 2, .1, 30);
      camera.position.z = 7;
      const stack = new T.Group();
      scene.add(stack, new T.HemisphereLight(0xffffff, 0xbab4ae, 1.7));
      const sun = new T.DirectionalLight(0xfffaf0, 1.95);
      sun.position.set(-3, 5, 6);
      scene.add(sun);
      const paper = (color: number) => new T.MeshStandardMaterial({ color, roughness: .93 });
      const sheet = new T.BoxGeometry(4.9, 2.5, .058);
      const count = number === "03" ? 8 : number === "02" ? 4 : 6;
      for (let i = count - 1; i >= 0; i--) {
        const page = new T.Mesh(sheet, paper(i ? 0xdedbd4 : 0xf9f6ee));
        page.position.set(Math.sin(i * 4) * .06, -i * .012, -i * .09);
        page.rotation.z = Math.sin(i * 7) * .038;
        stack.add(page);
      }
      const fold = (vertices: number[], color: number) => {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
        geometry.computeVertexNormals();
        stack.add(new T.Mesh(geometry, paper(color)));
      };
      fold([-2.45,-1.25,.031, 2.45,-1.25,.031, 0,.38,.061], 0xeeeae2);
      fold([-2.45,1.25,.032, 0,-.48,.118, 2.45,1.25,.032], 0xc6c0b5);
      fold([-2.45,1.25,.035, 0,-.43,.13, 2.45,1.25,.035], 0xfbf9f3);
      const art = document.createElement("canvas");
      art.width = 980;
      art.height = 500;
      const ctx = art.getContext("2d")!;
      ctx.fillStyle = "#171614";
      ctx.font = "bold 37px Arial";
      ctx.fillText("knockmail.", 52, 75);
      ctx.save();
      ctx.translate(95, 401);
      ctx.rotate(-.09);
      ctx.font = "italic bold 150px Georgia";
      ctx.fillText(title, 0, 0, 720);
      ctx.restore();
      ctx.strokeStyle = "#88847a";
      ctx.lineWidth = 2;
      for (const radius of [50, 39]) {
        ctx.beginPath();
        ctx.arc(638, 94, radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let y = 68; y <= 124; y += 14) {
        ctx.beginPath();
        ctx.moveTo(665, y);
        ctx.bezierCurveTo(710, y - 25, 744, y + 25, 820, y);
        ctx.stroke();
      }
      ctx.fillStyle = target.matches("a:not([aria-current])") ? "#d9d5ca" : "#ffcd08";
      ctx.fillRect(810, 27, 133, 151);
      ctx.strokeStyle = "#fffdf8";
      ctx.lineWidth = 9;
      ctx.setLineDash([5, 8]);
      ctx.strokeRect(810, 27, 133, 151);
      ctx.fillStyle = "#151411";
      ctx.font = "bold 69px Arial";
      ctx.textAlign = "center";
      ctx.fillText(number, 876, 126);
      const texture = new T.CanvasTexture(art);
      texture.colorSpace = T.SRGBColorSpace;
      const print = new T.Mesh(new T.PlaneGeometry(4.9, 2.5), new T.MeshBasicMaterial({ map: texture, transparent: true }));
      print.position.z = .135;
      stack.add(print);
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0, x = 0, y = 0, lift = 0;
      const angle = number === "02" ? -.045 : .055;
      stack.rotation.set(-.68, 0, angle);
      function draw() {
        frame = 0;
        const goal = motion.matches ? 0 : lift;
        const pitch = -.68 + goal * (.36 + y * .13);
        const yaw = goal * x * .23;
        stack.rotation.x += (pitch - stack.rotation.x) * .22;
        stack.rotation.y += (yaw - stack.rotation.y) * .22;
        renderer.render(scene, camera);
        if (Math.abs(stack.rotation.x - pitch) + Math.abs(stack.rotation.y - yaw) > .002) frame = requestAnimationFrame(draw);
      }
      const update = () => { if (!frame) frame = requestAnimationFrame(draw); };
      const resize = () => {
        const { clientWidth: w, clientHeight: h } = surface;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = 2.98 / camera.aspect / Math.tan(16 * Math.PI / 180);
        camera.updateProjectionMatrix();
        update();
      };
      const move = (event: Event) => {
        const box = target.getBoundingClientRect();
        if (event instanceof PointerEvent) {
          x = (event.clientX - box.left) / box.width - .5;
          y = (event.clientY - box.top) / box.height - .5;
        }
        lift = 1;
        update();
      };
      const reset = () => { x = y = lift = 0; update(); };
      const observer = new ResizeObserver(resize);
      observer.observe(surface);
      target.addEventListener("pointermove", move);
      target.addEventListener("pointerleave", reset);
      target.addEventListener("focus", move);
      target.addEventListener("blur", reset);
      motion.addEventListener("change", reset);
      const lost = (event: Event) => { event.preventDefault(); surface.removeAttribute("data-ready"); };
      const ready = () => { resize(); surface.dataset.ready = "true"; };
      surface.addEventListener("webglcontextlost", lost);
      surface.addEventListener("webglcontextrestored", ready);
      ready();
      dispose = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerleave", reset);
        target.removeEventListener("focus", move);
        target.removeEventListener("blur", reset);
        motion.removeEventListener("change", reset);
        surface.removeEventListener("webglcontextlost", lost);
        surface.removeEventListener("webglcontextrestored", ready);
        stack.children.forEach(child => {
          if (child instanceof T.Mesh) { child.geometry.dispose(); child.material.dispose(); }
        });
        texture.dispose();
        renderer.dispose();
      };
    }).catch(() => surface.removeAttribute("data-ready"));
    return () => { stopped = true; dispose(); };
  }, [number, title]);
  return <canvas ref={canvas} className="mail-model" />;
}
