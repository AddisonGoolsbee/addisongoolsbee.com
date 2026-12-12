import {
  AdditiveBlending,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  Vector3,
  type MeshToonMaterial,
} from "three";
import { toon } from "../../engine/style";

export const HALF = 8.5 * (Math.PI / 180);
export const BEAM_LENGTH = 90;

export type Light = "white" | "sea" | "gold";
export const LIGHT: Record<Light, string> = { white: "#fff5dc", sea: "#7ff0d8", gold: "#ffcf3f" };

export interface Reveal {
  material: MeshToonMaterial;
  on: { value: number };
}

export function createBeam() {
  const uniforms = {
    uBeamPos: { value: new Vector3() },
    uBeamDir: { value: new Vector3(0, 0, 1) },
    uBeamCos: { value: Math.cos(HALF) },
    uBeamColor: { value: new Color(LIGHT.white) },
  };

  const reveal = (tint: string, o: { vertexColors?: boolean } = {}): Reveal => {
    const material = toon(tint, o);
    const on = { value: 0 };
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms, { uOn: on });
      s.vertexShader =
        "varying vec3 vRevealPos;\n" +
        s.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
#ifdef USE_INSTANCING
vRevealPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
vRevealPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`,
        );
      s.fragmentShader =
        "varying vec3 vRevealPos;\nuniform vec3 uBeamPos;\nuniform vec3 uBeamDir;\nuniform float uBeamCos;\nuniform vec3 uBeamColor;\nuniform float uOn;\n" +
        s.fragmentShader
          .replace(
            "void main() {",
            `void main() {
  vec3 revealRay = vRevealPos - uBeamPos;
  float revealCos = dot(normalize(revealRay), uBeamDir);
  if (uOn < 0.5 || revealCos < uBeamCos) discard;
  float revealRim = 1.0 - smoothstep(uBeamCos, uBeamCos + 0.0025, revealCos);`,
          )
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += uBeamColor * (0.28 + 0.9 * revealRim);");
    };
    material.customProgramCacheKey = () => "lighthouse-reveal";
    return { material, on };
  };

  const geometry = new CylinderGeometry(Math.tan(HALF) * BEAM_LENGTH, 0.2, BEAM_LENGTH, 28, 1, true);
  geometry.translate(0, BEAM_LENGTH / 2, 0);
  geometry.rotateX(Math.PI / 2);
  const coneMaterial = new ShaderMaterial({
    uniforms: { uColor: uniforms.uBeamColor, uOpacity: { value: 0 } },
    vertexShader: `
varying float vAlong;
varying float vFacing;
void main() {
  vAlong = position.z / ${BEAM_LENGTH.toFixed(1)};
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlong;
varying float vFacing;
void main() {
  float a = uOpacity * pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.7) * (0.25 + 0.75 * vFacing * vFacing);
  gl_FragColor = vec4(uColor * a, a);
}`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
  });
  const cone = new Mesh(geometry, coneMaterial);
  cone.renderOrder = 5;

  const tmp = new Vector3();
  const tints = { white: new Color(LIGHT.white), sea: new Color(LIGHT.sea), gold: new Color(LIGHT.gold) };
  const angleTo = (p: Vector3) => tmp.subVectors(p, uniforms.uBeamPos.value).normalize().angleTo(uniforms.uBeamDir.value);

  return {
    uniforms,
    reveal,
    cone,
    opacity: coneMaterial.uniforms.uOpacity,
    angleTo,
    lit: (p: Vector3, margin = 0) => angleTo(p) < HALF + margin,
    set(pos: Vector3, dir: Vector3, light: Light) {
      uniforms.uBeamPos.value.copy(pos);
      uniforms.uBeamDir.value.copy(dir).normalize();
      uniforms.uBeamColor.value.lerp(tints[light], 0.12);
    },
  };
}

export type Beam = ReturnType<typeof createBeam>;
