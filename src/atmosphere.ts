import * as T from 'three'
import noise from './noise.glsl?raw'

/**
 * Shared physical Rayleigh / Mie atmospheric scattering halo shell (03.2)
 * used on Aurelia (Lyra), Nereid, and Vulcan (Cinder) with sunset terminator tinting
 * and soft optical limb falloff. Costs zero GPU time outside camera frustum.
 */
export function makeAtmosphere(
  radius: number,
  colorDay: number,
  colorSunset: number,
  density: number,
  grain: T.Texture,
  timeUniform: { value: number }
): T.Mesh<T.SphereGeometry, T.ShaderMaterial> {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.BackSide,
    uniforms: {
      grain: { value: grain },
      time: timeUniform,
      sunDir: { value: new T.Vector3(1, 0, 0) },
      uDay: { value: new T.Color(colorDay) },
      uSunset: { value: new T.Color(colorSunset) },
      uDensity: { value: density }
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: noise + `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vLocal;
      uniform vec3 sunDir, uDay, uSunset;
      uniform float time, uDensity;
      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        // Soft silky horizon haze peaking smoothly along the outer planetary limb.
        float rim = clamp(dot(n, viewDir), 0.0, 1.0);
        float scatter = pow(1.0 - rim, 4.6) * smoothstep(0.0, 0.22, rim) * uDensity * 1.45;
        // Sun-facing Mie forward scatter vs warm terminator sunset band!
        float sunFacing = dot(normalize(n - viewDir * min(rim,.999)), normalize(sunDir));
        float dayMask = smoothstep(-0.32, 0.45, sunFacing);
        float twilight = (sunFacing + 0.05) / 0.28;
        float sunsetBand = exp(-twilight*twilight);
        float forward = pow(max(0.0,dot(viewDir,sunDir)),8.0);
        scatter *= 0.78 + 0.78*forward;
        float mist = 0.85 + 0.30 * noise3(normalize(vLocal) * 6.5 + vec3(time * 0.015, 0.0, 0.0));
        vec3 col = mix(uDay, uSunset, sunsetBand * 0.53) * scatter * (dayMask * 0.92 + sunsetBand * 0.55) * mist;
        gl_FragColor = vec4(col, clamp(scatter * (dayMask + sunsetBand * 0.32) * 0.9, 0.0, 0.9));
      }
    `
  })
  const mesh = new T.Mesh(new T.SphereGeometry(radius, 64, 40), mat)
  mesh.frustumCulled = true
  return mesh
}
