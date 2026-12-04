import * as THREE from 'three'
import { assetUrl } from '../support'

export type FireworkTextures = {
  spark: THREE.Texture
  sparkAlt: THREE.Texture
  star: THREE.Texture
}

function prepare(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.premultiplyAlpha = false
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

export function loadFireworkTextures(): Promise<FireworkTextures> {
  const loader = new THREE.TextureLoader()
  const load = (name: string) =>
    loader.loadAsync(assetUrl(`textures/kenney/${name}`)).then(prepare)
  return Promise.all([load('spark_06.png'), load('spark_05.png'), load('star_08.png')]).then(
    ([spark, sparkAlt, star]) => ({ spark, sparkAlt, star }),
  )
}
