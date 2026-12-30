"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function EnvelopeCanvas({ number, title }: { number: string; title: string }) {
  const router = useRouter();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const surface = canvas.current;
    const target = surface?.closest("a,button") ?? surface?.parentElement;
    if (!surface || !target) return;
    const toggleFallback = () => {
      if (!surface.dataset.ready && target instanceof HTMLButtonElement) {
        target.setAttribute("aria-pressed", String(target.getAttribute("aria-pressed") !== "true"));
      }
    };
    target.addEventListener("click", toggleFallback);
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
      // Share one canvas of fine paper fibres across all the cut pieces.
      const grain = document.createElement("canvas");
      grain.width = grain.height = 256;
      const fibres = grain.getContext("2d")!;
      fibres.fillStyle = "#fff";
      fibres.fillRect(0, 0, 256, 256);
      fibres.fillStyle = "rgba(85,65,40,.032)";
      for (let i = 0; i < 8500; i++) fibres.fillRect(Math.random()*256, Math.random()*256, 1.6, .8);
      const stock = new T.CanvasTexture(grain);
      stock.colorSpace = T.SRGBColorSpace;
      const paper = (color: number) => new T.MeshStandardMaterial({ color, map: stock, roughness: .96, side: T.DoubleSide });
      const sheet = new T.BoxGeometry(4.9, 2.5, .043);
      const count = number === "03" ? 9 : number === "02" ? 4 : 6;
      const cover = new T.Group();
      stack.add(cover);
      for (let i = count - 1; i >= 0; i--) {
        const page = new T.Mesh(sheet, paper(i ? (i % 2 ? 0xf7f4ee : 0xeee9df) : 0xe2d9cb));
        page.position.set(Math.sin(i * 4) * .045, -i * .012, -i * .045);
        page.rotation.z = Math.sin(i * 7) * .026;
        (i ? stack : cover).add(page);
      }
      const fold = (vertices: number[], color: number) => {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
        geometry.setAttribute("uv", new T.Float32BufferAttribute([0,0,.5,1,1,0], 2));
        geometry.computeVertexNormals();
        const mesh = new T.Mesh(geometry, paper(color));
        cover.add(mesh);
        return mesh;
      };
      fold([-2.45,-1.25,.08, 0,0,.089, -2.45,1.25,.08], 0xfffdf7);
      fold([2.45,-1.25,.08, 2.45,1.25,.08, 0,0,.089], 0xf6f3ec);
      fold([-2.45,-1.25,.09, 2.45,-1.25,.09, 0,.25,.108], 0xfbf9f4);
      const crease = fold([-2.45,1.25,.11, 0,-.51,.114, 2.45,1.25,.11], 0xc4bbab);
      const flap = fold([-2.45,0,0, 0,-1.70,.025, 2.45,0,0], 0xfffefa);
      flap.position.set(0,1.25,.12);
      const note = document.createElement("canvas");
      note.width = 880;
      note.height = 420;
      const ink = note.getContext("2d")!;
      ink.fillStyle = "#fffdf7";
      ink.fillRect(0,0,880,420);
      ink.fillStyle = "#ffca0a";
      ink.fillRect(0,0,880,18);
      ink.fillStyle = "#191917";
      ink.font = "bold 56px Arial";
      ink.fillText(target instanceof HTMLButtonElement ? target.querySelector(".folio")?.textContent?.slice(2).trim() || "Hello from KnockMail." : target.querySelector(":scope > span:last-child")?.textContent || "KnockMail", 48, 105, 780);
      ink.fillStyle = "#cdc9c1";
      for (const [i,width] of [740,630,390].entries()) ink.fillRect(50,155+i*40,width,10);
      const stationery = new T.CanvasTexture(note);
      stationery.colorSpace = T.SRGBColorSpace;
      const letter = new T.Mesh(new T.PlaneGeometry(4.35,2.12), new T.MeshBasicMaterial({map: stationery}));
      letter.position.z = .056;
      cover.add(letter);
      const art = document.createElement("canvas");
      art.width = 980;
      art.height = 500;
      const ctx = art.getContext("2d")!;
      ctx.fillStyle = "#171614";
      ctx.font = "bold 37px Arial";
      ctx.fillText("knockmail.", 52, 75);
      ctx.save();
      ctx.translate(82, 435);
      ctx.rotate(-.09);
      ctx.font = "italic bold 129px Georgia";
      ctx.fillText(title, 0, 0, 720);
      ctx.restore();
      ctx.fillStyle = "#77736b";
      for (let i = 0; i < 78; i++) ctx.fillRect(624 + i*4, 470, 2, -(i%3===0?19:10));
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
      // Move the postage with the flap while the inscription stays on the pocket.
      const postage = document.createElement("canvas");
      postage.width = art.width;
      postage.height = art.height;
      const postal = postage.getContext("2d")!;
      postal.drawImage(art, 0, 0, 980, 200, 0, 0, 980, 200);
      ctx.clearRect(0, 0, 980, 200);
      const stamp = new T.CanvasTexture(postage);
      stamp.colorSpace = T.SRGBColorSpace;
      const label = new T.Mesh(new T.PlaneGeometry(4.9, 2.5), new T.MeshBasicMaterial({ map: stamp, transparent: true }));
      label.position.set(0, -1.25, .036);
      flap.add(label);
      const texture = new T.CanvasTexture(art);
      texture.colorSpace = T.SRGBColorSpace;
      const print = new T.Mesh(new T.PlaneGeometry(4.9, 2.5), new T.MeshBasicMaterial({ map: texture, transparent: true }));
      print.position.z = .155;
      cover.add(print);
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      let frame = 0, x = 0, y = 0, lift = 0, progress = 0, previous = 0;
      let opened = target.getAttribute("aria-pressed") === "true";
      let navigation: number | undefined;
      const angle = number === "02" ? -.045 : .055;
      stack.rotation.set(-.68, 0, angle);
      const smooth = (t: number) => T.MathUtils.smootherstep(t, 0, 1);
      function draw(time: number) {
        frame = 0;
        const dt = Math.min(40, time - previous);
        previous = time;
        const end = opened ? 1 : 0;
        progress = motion.matches ? end : T.MathUtils.clamp(progress + (opened ? 1 : -1)*dt/650, 0, 1);
        const open = smooth(progress / .69);
        const slide = smooth((progress - .58) / .42);
        const goal = motion.matches ? 0 : lift;
        const pitch = -.68 + goal * (.30 + y * .13) + open * .08;
        const yaw = goal * x * .28;
        const ease = motion.matches ? 1 : 1 - Math.exp(-dt / 95);
        stack.rotation.x += (pitch - stack.rotation.x) * ease;
        stack.rotation.y += (yaw - stack.rotation.y) * ease;
        cover.position.z += ((goal * .24 + open * .12) - cover.position.z) * ease;
        flap.rotation.x = -open * 3.24;
        flap.position.z = .12 - .19 * smooth((open - .52) / .45);
        label.visible = open < .54;
        crease.visible = progress < .07;
        letter.position.y = -.08 + slide * 1.23;
        letter.rotation.z = -.035 * slide;
        stack.scale.setScalar(1 - .21 * open);
        stack.position.y = -.45 * open;
        renderer.render(scene, camera);
        if (progress !== end || Math.abs(stack.rotation.x - pitch) + Math.abs(stack.rotation.y - yaw)
          + Math.abs(cover.position.z - goal * .24 - open * .12) > .002) frame = requestAnimationFrame(draw);
      }
      const update = () => { if (!frame) frame = requestAnimationFrame(draw); };
      const resize = () => {
        const { clientWidth: w, clientHeight: h } = surface;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.position.z = 3.14 / camera.aspect / Math.tan(16 * Math.PI / 180);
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
      const activate = (event: Event) => {
        if (!(event instanceof MouseEvent) || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !surface.dataset.ready) return;
        if (target instanceof HTMLAnchorElement) {
          if (motion.matches) return;
          event.preventDefault();
          if (navigation !== undefined) return;
          if (!target.hasAttribute("aria-current")) {
            navigation = window.setTimeout(() => {
              navigation = undefined;
              router.push(target.pathname);
            }, 710);
          }
        }
        opened = !opened;
        if (target instanceof HTMLButtonElement) target.setAttribute("aria-pressed", String(opened));
        update();
      };
      target.addEventListener("click", activate);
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
        window.clearTimeout(navigation);
        target.removeEventListener("click", activate);
        cancelAnimationFrame(frame);
        observer.disconnect();
        target.removeEventListener("pointermove", move);
        target.removeEventListener("pointerleave", reset);
        target.removeEventListener("focus", move);
        target.removeEventListener("blur", reset);
        motion.removeEventListener("change", reset);
        surface.removeEventListener("webglcontextlost", lost);
        surface.removeEventListener("webglcontextrestored", ready);
        stack.traverse(child => {
          if (child instanceof T.Mesh) { child.geometry.dispose(); child.material.dispose(); }
        });
        stamp.dispose();
        stock.dispose();
        stationery.dispose();
        texture.dispose();
        renderer.dispose();
      };
    }).catch(() => surface.removeAttribute("data-ready"));
    return () => { stopped = true; target.removeEventListener("click", toggleFallback); dispose(); };
  }, [number, title, router]);
  return <canvas ref={canvas} className="mail-model" />;
}
