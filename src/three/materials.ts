import * as THREE from 'three';
import * as T from './textures';

// A Lambert material whose texture is tinted by the vertex colour where the texture is
// transparent (plaster, tiles, stones) and shown as painted where it is opaque (windows, doors).
function tinted(map: THREE.Texture, key: string) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <map_fragment>',
        'vec4 tx = texture2D( map, vMapUv );\n\tdiffuseColor.rgb *= mix( vColor.rgb * tx.rgb, tx.rgb, tx.a );',
      )
      .replace('#include <color_fragment>', '');
  };
  m.customProgramCacheKey = () => `tint-${key}`;
  return m;
}

export interface Materials {
  facade: THREE.Material;
  ground: THREE.Material;
  stone: THREE.Material;
  tiles: THREE.Material;
  cobble: THREE.Material;
  paving: THREE.Material;
  asphalt: THREE.Material;
  yard: THREE.Material;
  plain: THREE.Material;
  water: THREE.Material;
  glow: THREE.Material;
  graffiti: THREE.Material;
  skyline: THREE.Material;
  blob: THREE.Material;
}

let cache: Materials | null = null;

export function materials(): Materials {
  if (cache) return cache;
  cache = {
    facade: tinted(T.facadeTexture(), 'facade'),
    ground: tinted(T.groundTexture(), 'ground'),
    stone: tinted(T.stoneTexture(), 'stone'),
    tiles: tinted(T.tileTexture(), 'tiles'),
    cobble: tinted(T.cobbleTexture(), 'cobble'),
    paving: tinted(T.pavingTexture(), 'paving'),
    asphalt: tinted(T.asphaltTexture(), 'asphalt'),
    yard: tinted(T.yardTexture(), 'yard'),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }),
    water: new THREE.MeshPhongMaterial({
      map: T.waterTexture(), color: '#ffffff', specular: '#fff0d0', shininess: 80, emissive: '#06303c',
    }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    graffiti: new THREE.MeshLambertMaterial({
      map: T.graffitiTexture(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    skyline: new THREE.MeshBasicMaterial({
      map: T.skylineTexture(), transparent: true, depthWrite: false, fog: false, side: THREE.BackSide,
    }),
    blob: new THREE.MeshBasicMaterial({ map: T.blobTexture(), transparent: true, depthWrite: false }),
  };
  return cache;
}
