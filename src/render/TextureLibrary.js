import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RGBAFormat, RepeatWrapping, Texture, TextureLoader, UnsignedByteType, WebGLArrayRenderTarget } from 'three';
import { FullscreenPass } from './Fullscreen.js';

const COPY = /* glsl */ `
uniform sampler2D uSource;
in vec2 vUv;
out vec4 fragColor;
void main() { fragColor = textureLod(uSource, vUv, 0.0); }`;

/** 解码图片并关闭预乘与色彩转换，保证 alpha 通道中的数据不被破坏。 */
async function loadBitmapTexture(url) {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' });
  const texture = new Texture(bitmap);
  texture.flipY = false;
  texture.colorSpace = NoColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export class TextureLibrary {
  constructor(renderer, { size, anisotropy, base = `${import.meta.env.BASE_URL}assets/textures/` }) {
    this.renderer = renderer;
    this.size = size;
    this.anisotropy = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy());
    this.base = base;
    this.loader = new TextureLoader();
  }

  /** 将一组同规格贴图合成纹理数组，节省采样器数量。 */
  async loadArray(files, size = this.size) {
    const target = new WebGLArrayRenderTarget(size, size, files.length, {
      type: UnsignedByteType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
      wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: this.anisotropy, generateMipmaps: true, depthBuffer: false,
    });
    const pass = new FullscreenPass(COPY, { uSource: { value: null } });
    const textures = await Promise.all(files.map((file) => loadBitmapTexture(this.base + file)));
    textures.forEach((texture, layer) => {
      pass.uniforms.uSource.value = texture;
      pass.render(this.renderer, target, layer);
      texture.source.data.close();
      texture.dispose();
    });
    pass.dispose();
    return target.texture;
  }

  async loadMaterials(names, size) {
    const [albedo, normal] = await Promise.all([
      this.loadArray(names.map((n) => `${n}_albedo.avif`), size),
      this.loadArray(names.map((n) => `${n}_normal.avif`), size),
    ]);
    return { albedo, normal };
  }

  async load(url, configure) {
    const texture = await this.loader.loadAsync(this.base + url);
    texture.anisotropy = this.anisotropy;
    configure?.(texture);
    return texture;
  }
}
