// The hangar at night, where you look a plane over by torchlight.
import * as T from 'three';
export function makeHangar(size) {
  const scene = new T.Scene(),
    std = (c, o) => new T.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
  scene.background = new T.Color('#0f1826');
  scene.fog = new T.Fog('#0f1826', size * 1.2, size * 4);
  scene.add(new T.HemisphereLight('#a9c4e6', '#3a3630', 1.05));
  const lamp = new T.DirectionalLight('#ffd9a0', 0.9);
  lamp.position.set(-size, size * 0.9, size * 0.5);
  scene.add(lamp);
  const floor = new T.Mesh(new T.CircleGeometry(size * 3, 40), std('#4c545e', { roughness: 0.65 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const line = new T.Mesh(new T.PlaneGeometry(size * 1.6, 0.22), std('#d9a21e'));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.015;
  scene.add(line);
  // A half pipe over the plane, with ribs, and a dark wall at each end.
  const arch = new T.CylinderGeometry(size * 1.9, size * 1.9, size * 5, 24, 1, true, 0, Math.PI);
  arch.rotateZ(Math.PI / 2);
  arch.rotateX(-Math.PI / 2);
  const shell = new T.Mesh(arch, std('#3d536b', { side: T.DoubleSide, flatShading: true }));
  scene.add(shell);
  const hoop = new T.TorusGeometry(size * 1.87, size * 0.012, 5, 24, Math.PI);
  hoop.rotateY(Math.PI / 2);
  for (let i = -3; i <= 3; i++) {
    const o = new T.Mesh(hoop, std('#5b738c'));
    o.position.x = i * size * 0.55;
    scene.add(o);
  }
  const glow = new T.MeshBasicMaterial({ color: '#ffe6b8', fog: false }),
    bar = new T.BoxGeometry(size * 0.16, 0.12, 0.3);
  for (let i = -2; i <= 2; i++)
    for (const z of [-1, 1]) {
      const b = new T.Mesh(bar, glow);
      b.position.set(i * size * 0.5, size * 1.5, z * size * 0.7);
      scene.add(b);
    }
  const shade = new T.Mesh(
    new T.CircleGeometry(1, 28),
    new T.MeshBasicMaterial({ color: '#05080c', transparent: true, opacity: 0.42, depthWrite: false }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.01;
  shade.scale.set(size * 0.5, size * 0.14, 1);
  scene.add(shade);
  const torch = new T.SpotLight('#fff3da', 0, 0, 0.3, 0.55, 0);
  scene.add(torch, torch.target);
  return {
    scene,
    torch,
    dispose() {
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
      torch.dispose();
    },
  };
}
